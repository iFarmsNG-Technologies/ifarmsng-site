-- Tracks the email sent to the team for each inquiry. Inquiries stored before
-- this migration count as not yet sent.
ALTER TABLE inquiries
    ADD COLUMN notified_at     TIMESTAMPTZ,
    ADD COLUMN notify_attempts INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN next_notify_at  TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX inquiries_unnotified_idx ON inquiries (next_notify_at) WHERE notified_at IS NULL;
