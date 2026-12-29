mod inquiry;
mod notify;
mod rate_limit;
mod routes;

use std::{env, error::Error, net::SocketAddr, sync::Arc, time::Duration};

use sqlx::{PgPool, postgres::PgPoolOptions};
use tokio::sync::Notify;
use tower_http::services::{ServeDir, ServeFile};

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    tracing_subscriber::fmt::init();
    match dotenvy::dotenv() {
        // The original error quotes the line, which may contain a password.
        Err(dotenvy::Error::LineParse(..)) => {
            return Err("a line in .env is not valid: put values that contain spaces, # or $ in single quotes".into());
        }
        Err(error) if !error.not_found() => return Err(error.into()),
        _ => {}
    }

    let mailer = notify::Mailer::from_settings(|name| env::var(name).ok())?;
    let pool = connect_database().await?;
    let new_inquiry = Arc::new(Notify::new());
    match (&pool, mailer) {
        (Some(pool), Some(mailer)) => {
            tokio::spawn(notify::run(pool.clone(), mailer, new_inquiry.clone()));
        }
        (Some(_), None) => {
            tracing::warn!("SMTP_HOST is not set: inquiries are stored but not emailed")
        }
        (None, _) => {}
    }
    let trust_proxy = env::var("TRUST_PROXY").is_ok_and(|value| value == "true");

    let dist = "../frontend/ifarmsng-web/out"; // adjust if the folder lives elsewhere, e.g. "frontend/out"

    let spa = ServeDir::new(dist)
        .append_index_html_on_directories(true)
        .fallback(ServeFile::new(format!("{dist}/404.html")));

    let app =
        routes::api(routes::AppState::new(pool, trust_proxy, new_inquiry)).fallback_service(spa);

    let listener = tokio::net::TcpListener::bind("0.0.0.0:3000").await?;
    tracing::info!("Server running on http://0.0.0.0:3000");
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await?;
    Ok(())
}

/// Connects and applies pending migrations. Without `DATABASE_URL` the site
/// still runs, which is enough for working on the pages.
async fn connect_database() -> Result<Option<PgPool>, Box<dyn Error>> {
    let Some(url) = env::var("DATABASE_URL").ok().filter(|url| !url.is_empty()) else {
        tracing::warn!("DATABASE_URL is not set: the contact form will not accept inquiries");
        return Ok(None);
    };
    let pool = PgPoolOptions::new()
        .acquire_timeout(Duration::from_secs(5))
        .connect(&url)
        .await?;
    sqlx::migrate!().run(&pool).await?;
    Ok(Some(pool))
}
