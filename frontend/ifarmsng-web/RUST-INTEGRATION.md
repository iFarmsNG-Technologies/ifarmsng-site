# Connecting this site to the Rust backend

> Section 1 describes what is implemented in `backend/`. Sections 2 to 4 are earlier suggestions, written
> for a different version of the backend, and mostly not applied yet.

## 1. The inquiry endpoint: `POST /api/inquiries`

The React form sends JSON: `full_name, company, email, phone, inquiry_type, subject, message, consent
("on"), website (honeypot), submission_id (UUID)`.

| Status | Meaning |
|---|---|
| 200 | Stored, or already stored under the same `submission_id` |
| 422 | `{"errors": {"field": "message"}}`, in form order |
| 429 | More than 10 valid inquiries from one address in 10 minutes |
| 400, 413, 415 | Malformed, too large (64 KB), or not JSON |
| 500, 503 | Database error, or `DATABASE_URL` not set |

Honeypot submissions get a 200 but are not stored.

Setup: create a PostgreSQL database, copy `.env.example` (repo root) to `.env`, set `DATABASE_URL`, and run
`cargo run` from `backend/`. Migrations are applied at startup.

Email: with the `SMTP_*` and `NOTIFY_*` settings from `.env.example`, each inquiry is emailed to the team
(`backend/src/notify.rs`). Failed emails are retried after 1 minute, then at growing intervals up to about
an hour, until they are sent. Inquiries stored while email was not set up are sent once it is.

Tests: `cargo test` skips the tests that need PostgreSQL. To run them all, set `DATABASE_URL` to a server
where the user may create databases, then run `cargo test -- --include-ignored`. CI does this.

## 2. Serve the exported site (`out/`) from Rust

Add `FRONTEND_DIR` to `Config` (optional string). In `build_router`, when it is set, serve the
site instead of the Askama pages:
```rust
use tower_http::services::{ServeDir, ServeFile};

if let Some(dir) = &state.config.frontend_dir {
    let site = ServeDir::new(dir)
        .precompressed_gzip()
        .not_found_service(ServeFile::new(format!("{dir}/404.html")));
    app = app.fallback_service(site);          // keep /health, /ready and /api/* routes
} else {
    app = app.route("/", get(pages::index)) /* ...existing Askama routes + fallback... */;
}
```
- Next writes real files (`privacy/index.html`), so you need no SPA fallback; unknown paths get a
  true 404 using `404.html`. `ServeDir` redirects `/privacy` to `/privacy/`.
- Caching: files under `/_next/static/` are content-hashed: send
  `Cache-Control: public, max-age=31536000, immutable`. HTML must be `no-cache`.
- `.env`: `FRONTEND_DIR=../ifarmsng-web/out`

## 3. Content-Security-Policy (important)

The Rust site currently sends `script-src 'self'`. Next's export puts **inline scripts** in each page
(2 on the home page: a tiny bootstrap and ~29 KB of page data), so with that CSP the page renders
but never becomes interactive and the form does nothing. Options:
1. **Quick:** in frontend mode use `script-src 'self' 'unsafe-inline'` (weaker XSS protection).
2. **Strict:** at build time, SHA-256 each inline script in `out/**/*.html` and list the hashes as
   `'sha256-...'` in `script-src` (regenerate on every build). Rust can compute these at startup.

Also allow what the page loads: `style-src 'self' https://fonts.googleapis.com`,
`font-src https://fonts.gstatic.com`, and, until you self-host the photos,
`img-src 'self' data: https://images.unsplash.com`.

## 4. Dev and Docker
- Dev: `cargo run` (:3000) + `npm run dev` (:3001). The Next dev server proxies `/api/*` to Rust,
  so there is no CORS to configure.
- Docker: add a Node stage (`npm ci && npm run build`) and `COPY --from=web /web/out /app/web`,
  then set `FRONTEND_DIR=/app/web`.
