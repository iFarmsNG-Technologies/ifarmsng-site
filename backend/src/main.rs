mod inquiry;
mod notify;
mod rate_limit;
mod routes;
mod site;

use std::{env, error::Error, net::SocketAddr, path::Path, sync::Arc, time::Duration};

use sqlx::{PgPool, postgres::PgPoolOptions};
use tokio::sync::Notify;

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

    let dir = env::var("FRONTEND_DIR").unwrap_or("../frontend/ifarmsng-web/out".into());
    if !Path::new(&dir).join("index.html").exists() {
        tracing::warn!("no website found in {dir}: build it, or set FRONTEND_DIR");
    }
    let api = routes::api(routes::AppState::new(pool, trust_proxy, new_inquiry));
    let app = site::with_site(api, &dir);

    let port: u16 = match env::var("PORT") {
        Ok(value) => value.parse().map_err(|_| "PORT must be a number")?,
        Err(_) => 3000,
    };
    let listener = tokio::net::TcpListener::bind(("0.0.0.0", port)).await?;
    tracing::info!("Server running on http://localhost:{port}");
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_requested())
    .await?;
    Ok(())
}

/// Waits for Ctrl+C, or for the signal a hosting service sends before a restart.
async fn shutdown_requested() {
    #[cfg(unix)]
    {
        use tokio::signal::unix::{SignalKind, signal};
        let mut terminate = signal(SignalKind::terminate()).expect("signals are available");
        tokio::select! {
            _ = tokio::signal::ctrl_c() => {}
            _ = terminate.recv() => {}
        }
    }
    #[cfg(not(unix))]
    let _ = tokio::signal::ctrl_c().await;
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
