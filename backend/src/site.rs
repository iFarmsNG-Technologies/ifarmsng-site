//! Serves the built website and sets the HTTP headers for every response.

use axum::{
    Router,
    extract::Request,
    http::{HeaderValue, StatusCode, header},
    middleware::{self, Next},
    response::Response,
};
use tower_http::{
    compression::CompressionLayer,
    services::{ServeDir, ServeFile},
};

/// Next.js puts inline scripts in every page, hence 'unsafe-inline'.
const CONTENT_SECURITY_POLICY: &str = "default-src 'self'; \
     script-src 'self' 'unsafe-inline'; \
     style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; \
     font-src 'self' https://fonts.gstatic.com; \
     img-src 'self' data: https://images.unsplash.com; \
     object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

/// Adds the website in `dir` to the API routes.
pub fn with_site(api: Router, dir: &str) -> Router {
    let files = ServeDir::new(dir).not_found_service(ServeFile::new(format!("{dir}/404.html")));
    api.fallback_service(files)
        .layer(middleware::from_fn(set_headers))
        .layer(CompressionLayer::new())
}

async fn set_headers(request: Request, next: Next) -> Response {
    let path = request.uri().path();
    let is_api = path.starts_with("/api/");
    let is_hashed = path.starts_with("/_next/static/");
    let mut response = next.run(request).await;

    let cache = if is_api {
        "no-store"
    } else if is_hashed && response.status() != StatusCode::NOT_FOUND {
        // These file names change whenever the content does.
        "public, max-age=31536000, immutable"
    } else {
        // Always ask whether there is a newer version.
        "no-cache"
    };
    let headers = response.headers_mut();
    for (name, value) in [
        (header::CACHE_CONTROL, cache),
        (header::CONTENT_SECURITY_POLICY, CONTENT_SECURITY_POLICY),
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        (header::REFERRER_POLICY, "strict-origin-when-cross-origin"),
    ] {
        headers.insert(name, HeaderValue::from_static(value));
    }
    response
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{body::Body, routing::get};
    use tower::ServiceExt;

    #[tokio::test]
    async fn serves_pages_with_the_right_status_and_caching() {
        let dir = std::env::temp_dir().join(format!("ifarmsng-site-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("_next/static")).unwrap();
        std::fs::create_dir_all(dir.join("privacy")).unwrap();
        for file in [
            "index.html",
            "404.html",
            "privacy/index.html",
            "_next/static/a.js",
        ] {
            std::fs::write(dir.join(file), file).unwrap();
        }
        let api = Router::new().route("/api/health", get(|| async { "ok" }));
        let app = with_site(api, dir.to_str().unwrap());

        for (path, status, cache) in [
            ("/", 200, "no-cache"),
            ("/privacy/", 200, "no-cache"),
            ("/privacy", 307, "no-cache"),
            ("/missing", 404, "no-cache"),
            (
                "/_next/static/a.js",
                200,
                "public, max-age=31536000, immutable",
            ),
            ("/_next/static/old.js", 404, "no-cache"),
            ("/api/health", 200, "no-store"),
        ] {
            let request = Request::get(path).body(Body::empty()).unwrap();
            let response = app.clone().oneshot(request).await.unwrap();
            assert_eq!(response.status(), status, "{path}");
            assert_eq!(response.headers()[header::CACHE_CONTROL], cache, "{path}");
        }
        std::fs::remove_dir_all(dir).unwrap();
    }
}
