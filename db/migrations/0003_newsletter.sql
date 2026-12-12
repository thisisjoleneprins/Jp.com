-- 0003 · Newsletter audience (Phase 5A): confirmation requests and the consent audit, rate limits, apply locks.
-- Resend decides who can currently receive email (contacts, Topics, unsubscribes, suppressions). These tables are not a
-- second subscriber list: they record what each person asked for and confirmed, and whether it reached Resend.
-- None of this is editorial content: db:push / db:pull and the content export never read these tables.

-- One row per sign-up request. The email address is kept with the request because it is needed to send the
-- confirmation, to apply the confirmed choice at Resend (and retry it), and as the record of who consented.
-- Unconfirmed requests are deleted 30 days after their link expires.
CREATE TABLE IF NOT EXISTS newsletter_requests (
  id               text        PRIMARY KEY,
  email            text        NOT NULL,
  email_hash       text        NOT NULL,
  collections      text[]      NOT NULL CHECK (cardinality(collections) BETWEEN 1 AND 2),
  consent_version  text        NOT NULL,
  token_hash       text        NOT NULL UNIQUE,
  status           text        NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'applying', 'complete', 'failed', 'stale', 'expired')),
  requested_at     timestamptz NOT NULL DEFAULT now(),
  expires_at       timestamptz NOT NULL,
  mail_status      text        NOT NULL DEFAULT 'queued' CHECK (mail_status IN ('queued', 'accepted', 'failed', 'skipped')),
  mail_id          text,
  confirmed_at     timestamptz,
  completed_at     timestamptz,
  attempts         integer     NOT NULL DEFAULT 0,
  lease_until      timestamptz,
  last_error       text,
  provider_contact text,
  baseline         jsonb,
  applied          jsonb
);
CREATE INDEX IF NOT EXISTS newsletter_requests_email_idx ON newsletter_requests (email_hash, requested_at DESC);
CREATE INDEX IF NOT EXISTS newsletter_requests_status_idx ON newsletter_requests (status, expires_at);

-- Sign-up throttling that works across serverless instances (keys are hashes, never addresses).
CREATE TABLE IF NOT EXISTS newsletter_rate_events (
  id  bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  key text        NOT NULL,
  at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS newsletter_rate_events_key_idx ON newsletter_rate_events (key, at DESC);

-- One sign-up or apply at a time per address (key = "sub:" or "apply:" + address hash), so two requests for the
-- same person never run against Resend together. A lock expires on its own if a function dies mid-way.
CREATE TABLE IF NOT EXISTS newsletter_locks (
  key        text        PRIMARY KEY,
  holder     text        NOT NULL,
  until      timestamptz NOT NULL
);
