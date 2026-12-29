mod inquiry;
mod rate_limit;
mod routes;

use std::{env, error::Error, net::SocketAddr, time::Duration};

use sqlx::{PgPool, postgres::PgPoolOptions};
use tower_http::services::{ServeDir, ServeFile};

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    tracing_subscriber::fmt::init();
    if let Err(error) = dotenvy::dotenv()
        && !error.not_found()
    {
        return Err(error.into());
    }

    let pool = connect_database().await?;
    let trust_proxy = env::var("TRUST_PROXY").is_ok_and(|value| value == "true");

    let dist = "../frontend/ifarmsng-web/out"; // adjust if the folder lives elsewhere, e.g. "frontend/out"

    let spa = ServeDir::new(dist)
        .append_index_html_on_directories(true)
        .fallback(ServeFile::new(format!("{dist}/404.html")));

    let app = routes::api(routes::AppState::new(pool, trust_proxy)).fallback_service(spa);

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
