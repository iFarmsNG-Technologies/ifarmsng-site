use std::{
    net::{IpAddr, SocketAddr},
    sync::Arc,
    time::Duration,
};

use axum::{
    Json, Router,
    extract::{ConnectInfo, DefaultBodyLimit, State, rejection::JsonRejection},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use serde::Serialize;
use sqlx::PgPool;
use tokio::sync::Notify;

use crate::{
    inquiry::{FieldErrors, Inquiry, InquiryForm},
    rate_limit::RateLimiter,
};

/// Room for the longest valid inquiry, even in multi-byte scripts.
const MAX_BODY_BYTES: usize = 64 * 1024;

/// Generous because mobile networks put many people behind one address.
const MAX_INQUIRIES: u32 = 10;
const RATE_WINDOW: Duration = Duration::from_secs(10 * 60);

#[derive(Clone)]
pub struct AppState {
    /// `None` when no database is configured: the site works, the form does not.
    pool: Option<PgPool>,
    trust_proxy: bool,
    limiter: Arc<RateLimiter>,
    /// Signalled when an inquiry is stored, so that it is emailed right away.
    new_inquiry: Arc<Notify>,
}

impl AppState {
    pub fn new(pool: Option<PgPool>, trust_proxy: bool, new_inquiry: Arc<Notify>) -> Self {
        Self {
            pool,
            trust_proxy,
            limiter: Arc::new(RateLimiter::new(MAX_INQUIRIES, RATE_WINDOW)),
            new_inquiry,
        }
    }
}

pub fn api(state: AppState) -> Router {
    Router::new()
        .route("/api/health", get(|| async { "ok" }))
        .route("/api/inquiries", post(create_inquiry))
        .layer(DefaultBodyLimit::max(MAX_BODY_BYTES))
        .with_state(state)
}

#[derive(Serialize)]
struct Accepted {
    ok: bool,
}

#[derive(Serialize)]
struct Invalid {
    errors: FieldErrors,
}

async fn create_inquiry(
    State(state): State<AppState>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
    body: Result<Json<InquiryForm>, JsonRejection>,
) -> Response {
    let form = match body {
        Ok(Json(form)) => form,
        Err(rejection) => {
            // The form treats 422 as "show field errors", and there are none here.
            let status = match rejection.status() {
                StatusCode::UNPROCESSABLE_ENTITY => StatusCode::BAD_REQUEST,
                other => other,
            };
            return status.into_response();
        }
    };

    let accepted = || Json(Accepted { ok: true }).into_response();
    if form.is_spam() {
        // Look successful so that the bot has no reason to adapt.
        tracing::info!("discarded an inquiry that filled in the honeypot");
        return accepted();
    }

    let inquiry = match form.validate() {
        Ok(inquiry) => inquiry,
        Err(errors) => {
            return (StatusCode::UNPROCESSABLE_ENTITY, Json(Invalid { errors })).into_response();
        }
    };

    // Checked after validation so that correcting mistakes does not use up the limit.
    if !state
        .limiter
        .allow(client_ip(peer, &headers, state.trust_proxy))
    {
        return StatusCode::TOO_MANY_REQUESTS.into_response();
    }

    let Some(pool) = &state.pool else {
        tracing::error!("cannot store an inquiry: DATABASE_URL is not set");
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    };
    match store(pool, &inquiry).await {
        Ok(()) => {
            state.new_inquiry.notify_one();
            accepted()
        }
        Err(error) => {
            tracing::error!(%error, "failed to store an inquiry");
            StatusCode::INTERNAL_SERVER_ERROR.into_response()
        }
    }
}

async fn store(pool: &PgPool, inquiry: &Inquiry) -> sqlx::Result<()> {
    sqlx::query(
        "INSERT INTO inquiries
             (submission_id, full_name, company, email, phone, inquiry_type, subject, message)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (submission_id) DO NOTHING",
    )
    .bind(inquiry.submission_id)
    .bind(&inquiry.full_name)
    .bind(&inquiry.company)
    .bind(&inquiry.email)
    .bind(&inquiry.phone)
    .bind(&inquiry.inquiry_type)
    .bind(&inquiry.subject)
    .bind(&inquiry.message)
    .execute(pool)
    .await?;
    Ok(())
}

/// The visitor's address. Only the last `X-Forwarded-For` entry is used: our own
/// proxy adds it, while a visitor can put anything in the earlier ones.
fn client_ip(peer: SocketAddr, headers: &HeaderMap, trust_proxy: bool) -> IpAddr {
    let forwarded = || {
        let value = headers.get_all("x-forwarded-for").iter().next_back()?;
        value.to_str().ok()?.rsplit(',').next()?.trim().parse().ok()
    };
    trust_proxy
        .then(forwarded)
        .flatten()
        .unwrap_or_else(|| peer.ip())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{
        body::{Body, to_bytes},
        extract::connect_info::MockConnectInfo,
        http::Request,
    };
    use serde_json::{Value, json};
    use tower::ServiceExt;

    const ID: &str = "8c5a0f0e-6f0b-4a3e-9a55-0d8f6f1f2a11";

    fn app(pool: Option<PgPool>) -> Router {
        api(AppState::new(pool, false, Arc::default()))
            .layer(MockConnectInfo(SocketAddr::from(([192, 0, 2, 1], 1234))))
    }

    /// The body `ContactForm.tsx` sends, with some fields replaced.
    fn body(changes: Value) -> Value {
        let mut body = json!({
            "full_name": "Ada Obi", "company": "", "email": "ada@example.com", "phone": "",
            "inquiry_type": "commodity", "subject": "Rice supply",
            "message": "We would like regular rice supply.",
            "consent": "on", "website": "", "submission_id": ID,
        });
        for (key, value) in changes.as_object().unwrap() {
            body[key] = value.clone();
        }
        body
    }

    async fn send(app: &Router, body: String) -> (StatusCode, String) {
        let request = Request::post("/api/inquiries")
            .header("content-type", "application/json")
            .body(Body::from(body))
            .unwrap();
        let response = app.clone().oneshot(request).await.unwrap();
        let status = response.status();
        let bytes = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        (status, String::from_utf8(bytes.to_vec()).unwrap())
    }

    async fn count(pool: &PgPool) -> i64 {
        sqlx::query_scalar("SELECT count(*) FROM inquiries")
            .fetch_one(pool)
            .await
            .unwrap()
    }

    #[tokio::test]
    async fn invalid_fields_get_422_with_errors_in_form_order() {
        let changes = json!({ "full_name": "", "email": "nope", "consent": "" });
        let (status, text) = send(&app(None), body(changes).to_string()).await;
        assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);

        let errors = &serde_json::from_str::<Value>(&text).unwrap()["errors"];
        assert_eq!(errors["email"], "Please enter a valid email address.");
        let position = |field: &str| text.find(&format!("\"{field}\"")).unwrap();
        assert!(position("full_name") < position("email"));
        assert!(position("email") < position("consent"));
    }

    #[tokio::test]
    async fn malformed_requests_are_rejected() {
        let app = app(None);
        let bad_id = body(json!({ "submission_id": "x" })).to_string();
        assert_eq!(send(&app, bad_id).await.0, StatusCode::BAD_REQUEST);
        assert_eq!(send(&app, "{".into()).await.0, StatusCode::BAD_REQUEST);

        let huge = body(json!({ "message": "a".repeat(MAX_BODY_BYTES) })).to_string();
        assert_eq!(send(&app, huge).await.0, StatusCode::PAYLOAD_TOO_LARGE);
    }

    #[tokio::test]
    async fn without_a_database_the_form_does_not_claim_success() {
        let (status, _) = send(&app(None), body(json!({})).to_string()).await;
        assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    }

    #[tokio::test]
    async fn rate_limit_counts_only_valid_inquiries() {
        let app = app(None);
        for _ in 0..MAX_INQUIRIES + 1 {
            let invalid = body(json!({ "email": "" })).to_string();
            assert_eq!(
                send(&app, invalid).await.0,
                StatusCode::UNPROCESSABLE_ENTITY
            );
        }
        for _ in 0..MAX_INQUIRIES {
            let (status, _) = send(&app, body(json!({})).to_string()).await;
            assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
        }
        let (status, _) = send(&app, body(json!({})).to_string()).await;
        assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    }

    #[test]
    fn forwarded_address_is_used_only_behind_a_trusted_proxy() {
        let peer = SocketAddr::from(([127, 0, 0, 1], 1234));
        let mut headers = HeaderMap::new();
        headers.insert(
            "x-forwarded-for",
            "198.51.100.7, 203.0.113.9".parse().unwrap(),
        );
        assert_eq!(client_ip(peer, &headers, false), peer.ip());
        assert_eq!(client_ip(peer, &headers, true).to_string(), "203.0.113.9");
        assert_eq!(client_ip(peer, &HeaderMap::new(), true), peer.ip());
    }

    // Each test below gets its own temporary database with migrations applied.

    #[sqlx::test]
    #[ignore = "needs PostgreSQL: set DATABASE_URL and pass --include-ignored"]
    async fn stores_an_inquiry_once_even_if_it_is_retried(pool: PgPool) {
        let app = app(Some(pool.clone()));
        for _ in 0..2 {
            let (status, text) = send(&app, body(json!({})).to_string()).await;
            assert_eq!((status, text.as_str()), (StatusCode::OK, r#"{"ok":true}"#));
        }
        assert_eq!(count(&pool).await, 1);

        let row: (String, Option<String>, String, String) =
            sqlx::query_as("SELECT full_name, company, inquiry_type, message FROM inquiries")
                .fetch_one(&pool)
                .await
                .unwrap();
        let message = "We would like regular rice supply.".to_owned();
        assert_eq!(row, ("Ada Obi".into(), None, "commodity".into(), message));
    }

    #[sqlx::test]
    #[ignore = "needs PostgreSQL: set DATABASE_URL and pass --include-ignored"]
    async fn honeypot_submissions_look_accepted_but_are_not_stored(pool: PgPool) {
        let spam = body(json!({ "website": "https://spam.example" })).to_string();
        let (status, _) = send(&app(Some(pool.clone())), spam).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(count(&pool).await, 0);
    }

    #[sqlx::test]
    #[ignore = "needs PostgreSQL: set DATABASE_URL and pass --include-ignored"]
    async fn database_failures_are_reported(pool: PgPool) {
        sqlx::query("DROP TABLE inquiries")
            .execute(&pool)
            .await
            .unwrap();
        let (status, _) = send(&app(Some(pool)), body(json!({})).to_string()).await;
        assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
    }
}
