# Connecting this site to the Rust backend

## The inquiry endpoint: `POST /api/inquiries`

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

## Serving the site

The backend serves the built site (`npm run build`) from `FRONTEND_DIR`, and sets the caching and security
headers, in `backend/src/site.rs`. If a page should load something from another website, such as an image, add
that website to `CONTENT_SECURITY_POLICY` there, or browsers will block it.

In development, `npm run dev` (:3001) passes `/api/*` on to the backend (:3000). For hosting, see `DEPLOY.md`.
