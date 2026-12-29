//! Emails each stored inquiry to the team.
//!
//! The inquiries table doubles as the queue: whatever has no `notified_at` still
//! has to be sent. Nothing is lost if the email provider is down or the server
//! restarts. In rare cases, such as a crash right after sending, an inquiry may
//! be emailed twice.

use std::{fmt::Display, sync::Arc, time::Duration};

use lettre::{
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
    message::{Mailbox, Mailboxes, header::ContentType},
    transport::smtp::authentication::Credentials,
};
use sqlx::PgPool;
use tokio::sync::Notify;

/// How often to look for emails to retry. New inquiries are sent right away.
const POLL_INTERVAL: Duration = Duration::from_secs(60);
const SMTP_TIMEOUT: Duration = Duration::from_secs(30);

type Smtp = AsyncSmtpTransport<Tokio1Executor>;

pub struct Mailer<T = Smtp> {
    transport: T,
    from: Mailbox,
    to: Mailboxes,
}

impl Mailer {
    /// Reads the email settings. Returns `None` if `SMTP_HOST` is not set, and an
    /// error if it is but another setting is missing or wrong.
    pub fn from_settings(get: impl Fn(&str) -> Option<String>) -> Result<Option<Self>, String> {
        let get = |name: &str| get(name).filter(|value| !value.trim().is_empty());
        let require =
            |name: &str| get(name).ok_or(format!("{name} must be set when SMTP_HOST is set"));

        let Some(host) = get("SMTP_HOST") else {
            return Ok(None);
        };
        let username = require("SMTP_USERNAME")?;
        let password = require("SMTP_PASSWORD")?;
        let to = require("NOTIFY_TO")?
            .parse()
            .map_err(|e| format!("NOTIFY_TO is not a valid email address: {e}"))?;
        let from = get("NOTIFY_FROM")
            .unwrap_or_else(|| username.clone())
            .parse()
            .map_err(|e| format!("NOTIFY_FROM (or SMTP_USERNAME) is not a valid address: {e}"))?;

        // Both options are encrypted. 465 starts that way, 587 switches to it.
        let builder = match get("SMTP_PORT").as_deref().unwrap_or("465") {
            "465" => Smtp::relay(&host),
            "587" => Smtp::starttls_relay(&host),
            _ => return Err("SMTP_PORT must be 465 or 587".into()),
        }
        .map_err(|e| format!("SMTP_HOST cannot be used: {e}"))?;

        Ok(Some(Self {
            transport: builder
                .credentials(Credentials::new(username, password))
                .timeout(Some(SMTP_TIMEOUT))
                .build(),
            from,
            to,
        }))
    }
}

#[derive(sqlx::FromRow)]
struct Pending {
    id: i64,
    full_name: String,
    company: Option<String>,
    email: String,
    phone: Option<String>,
    inquiry_type: String,
    subject: String,
    message: String,
}

/// Sends waiting emails forever: when `wake` is signalled, and at every interval.
pub async fn run<T>(pool: PgPool, mailer: Mailer<T>, wake: Arc<Notify>)
where
    T: AsyncTransport + Sync,
    T::Error: Display,
{
    loop {
        mailer.send_pending(&pool).await;
        // Either outcome means it is time to look again.
        let _ = tokio::time::timeout(POLL_INTERVAL, wake.notified()).await;
    }
}

impl<T> Mailer<T>
where
    T: AsyncTransport + Sync,
    T::Error: Display,
{
    /// Sends what is due, stopping at the first failure: the next one would most
    /// likely fail too, and repeated bad logins can get an email account locked.
    async fn send_pending(&self, pool: &PgPool) {
        loop {
            match claim_next(pool).await {
                Ok(Some(inquiry)) => {
                    let id = inquiry.id;
                    if let Err(error) = self.send(pool, inquiry).await {
                        tracing::error!(id, %error, "failed to email an inquiry; will retry");
                        return;
                    }
                    tracing::info!(id, "emailed an inquiry");
                }
                Ok(None) => return,
                Err(error) => {
                    tracing::error!(%error, "failed to look for inquiries to email");
                    return;
                }
            }
        }
    }

    async fn send(&self, pool: &PgPool, inquiry: Pending) -> Result<(), String> {
        let message = self.compose(&inquiry).map_err(|e| e.to_string())?;
        self.transport
            .send(message)
            .await
            .map_err(|e| e.to_string())?;
        sqlx::query("UPDATE inquiries SET notified_at = now() WHERE id = $1")
            .bind(inquiry.id)
            .execute(pool)
            .await
            .map_err(|e| format!("sent, but could not record it: {e}"))?;
        Ok(())
    }

    fn compose(&self, inquiry: &Pending) -> Result<Message, lettre::error::Error> {
        let mut builder = Message::builder()
            .from(self.from.clone())
            .mailbox(lettre::message::header::To::from(self.to.clone()))
            .subject(format!("New inquiry: {}", inquiry.subject));
        // Lets the team answer the visitor by pressing Reply. Our own validation is
        // looser than the parser here, and an odd address must not block the email.
        if let Ok(address) = inquiry.email.parse() {
            builder = builder.reply_to(Mailbox::new(Some(inquiry.full_name.clone()), address));
        }
        builder
            .header(ContentType::TEXT_PLAIN)
            .body(format!(
                "New inquiry from the website.\n\n\
                 Name: {}\nCompany: {}\nEmail: {}\nPhone: {}\nInquiry type: {}\nSubject: {}\n\n{}\n",
                inquiry.full_name,
                inquiry.company.as_deref().unwrap_or("-"),
                inquiry.email,
                inquiry.phone.as_deref().unwrap_or("-"),
                inquiry.inquiry_type.replace('_', " "),
                inquiry.subject,
                inquiry.message,
            ))
    }
}

/// Picks the next inquiry due for sending. Its next attempt is scheduled up front
/// (after 1 minute, then 2, 4, ... up to about an hour), so a crash while sending
/// cannot lose it, and a second server instance does not send it as well.
async fn claim_next(pool: &PgPool) -> sqlx::Result<Option<Pending>> {
    sqlx::query_as(
        "UPDATE inquiries
         SET next_notify_at = now() + interval '1 minute' * power(2, least(notify_attempts, 6)),
             notify_attempts = notify_attempts + 1
         WHERE id = (
             SELECT id FROM inquiries
             WHERE notified_at IS NULL AND next_notify_at <= now()
             ORDER BY next_notify_at
             LIMIT 1
             FOR UPDATE SKIP LOCKED
         )
         RETURNING id, full_name, company, email, phone, inquiry_type, subject, message",
    )
    .fetch_optional(pool)
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use lettre::transport::stub::AsyncStubTransport;

    fn mailer(transport: AsyncStubTransport) -> Mailer<AsyncStubTransport> {
        Mailer {
            transport,
            from: "Website <site@example.com>".parse().unwrap(),
            to: "sales@example.com, boss@example.com".parse().unwrap(),
        }
    }

    fn inquiry() -> Pending {
        Pending {
            id: 1,
            full_name: "Ada Obi".into(),
            company: None,
            email: "ada@example.com".into(),
            phone: Some("+234 803 000 0000".into()),
            inquiry_type: "agro_processing".into(),
            subject: "Rice supply".into(),
            message: "We need 20 tonnes.".into(),
        }
    }

    fn settings(changes: &[(&str, &str)]) -> Result<Option<Mailer>, String> {
        let mut values = std::collections::HashMap::from([
            ("SMTP_HOST", "smtp.example.com"),
            ("SMTP_USERNAME", "site@example.com"),
            ("SMTP_PASSWORD", "secret"),
            ("NOTIFY_TO", "sales@example.com"),
        ]);
        values.extend(changes.iter().copied());
        Mailer::from_settings(|name| values.get(name).map(|value| value.to_string()))
    }

    #[tokio::test]
    async fn settings_are_optional_but_must_be_complete() {
        assert!(settings(&[("SMTP_HOST", "")]).unwrap().is_none());
        assert!(settings(&[]).unwrap().is_some());
        assert!(settings(&[("SMTP_PORT", "587")]).unwrap().is_some());
        for bad in [
            ("SMTP_PASSWORD", ""),
            ("SMTP_PORT", "25"),
            ("NOTIFY_TO", "not an address"),
            ("NOTIFY_FROM", "nope"),
        ] {
            let error = settings(&[bad]).err().unwrap();
            assert!(error.contains(bad.0), "{error}");
        }
    }

    #[test]
    fn email_has_the_details_and_replies_go_to_the_visitor() {
        let message = mailer(AsyncStubTransport::new_ok())
            .compose(&inquiry())
            .unwrap();
        assert_eq!(message.envelope().to().len(), 2);

        let text = String::from_utf8(message.formatted()).unwrap();
        for expected in [
            "Subject: New inquiry: Rice supply\r\n",
            "Reply-To: \"Ada Obi\" <ada@example.com>\r\n",
            "Company: -\r\n",
            "Inquiry type: agro processing\r\n",
            "We need 20 tonnes.",
        ] {
            assert!(text.contains(expected), "missing {expected:?} in:\n{text}");
        }
    }

    #[test]
    fn an_unusual_visitor_address_does_not_block_the_email() {
        let odd = Pending {
            email: "a..b@example.com".into(),
            ..inquiry()
        };
        let message = mailer(AsyncStubTransport::new_ok()).compose(&odd).unwrap();
        let text = String::from_utf8(message.formatted()).unwrap();
        assert!(text.contains("Email: a..b@example.com"));
    }

    // Each test below gets its own temporary database with migrations applied.

    async fn insert(pool: &PgPool, count: i32) {
        sqlx::query(
            "INSERT INTO inquiries (submission_id, full_name, email, inquiry_type, subject, message)
             SELECT gen_random_uuid(), 'Ada', 'ada@example.com', 'general', 'Hi', 'Hello'
             FROM generate_series(1, $1)",
        )
        .bind(count)
        .execute(pool)
        .await
        .unwrap();
    }

    async fn unsent(pool: &PgPool) -> i64 {
        sqlx::query_scalar("SELECT count(*) FROM inquiries WHERE notified_at IS NULL")
            .fetch_one(pool)
            .await
            .unwrap()
    }

    #[sqlx::test]
    #[ignore = "needs PostgreSQL: set DATABASE_URL and pass --include-ignored"]
    async fn sends_each_inquiry_once(pool: PgPool) {
        insert(&pool, 3).await;
        let mailer = mailer(AsyncStubTransport::new_ok());
        mailer.send_pending(&pool).await;
        mailer.send_pending(&pool).await;
        assert_eq!(mailer.transport.messages().await.len(), 3);
        assert_eq!(unsent(&pool).await, 0);
    }

    #[sqlx::test]
    #[ignore = "needs PostgreSQL: set DATABASE_URL and pass --include-ignored"]
    async fn failed_emails_wait_and_are_then_retried(pool: PgPool) {
        insert(&pool, 2).await;
        let broken = mailer(AsyncStubTransport::new_error());
        broken.send_pending(&pool).await;
        assert_eq!(broken.transport.messages().await.len(), 1);
        assert_eq!(unsent(&pool).await, 2);

        // Only the one that has not been tried is due.
        let working = mailer(AsyncStubTransport::new_ok());
        working.send_pending(&pool).await;
        assert_eq!(unsent(&pool).await, 1);

        // A long outage must not break the delay calculation.
        sqlx::query("UPDATE inquiries SET next_notify_at = now(), notify_attempts = 100000")
            .execute(&pool)
            .await
            .unwrap();
        working.send_pending(&pool).await;
        assert_eq!(unsent(&pool).await, 0);
    }
}
