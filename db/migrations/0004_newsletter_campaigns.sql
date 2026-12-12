-- 0004 · Newsletter campaigns (Phase 5B): issues composed in the Studio, their delivery state and history.
-- Additive only. None of this is editorial content: db:push / db:pull and the content export never read these tables.

-- Stories that a scheduled, sending or unresolved issue depends on. A column on the story row (not a separate table) so
-- "authorise a send" and "unpublish" both update the SAME row: on Neon (READ COMMITTED) one waits for the other and
-- re-checks its condition, so they can never both succeed. Unpublish requires an empty list; a send requires the
-- story to be published. Holds name campaign ids and are never exported.
ALTER TABLE content_documents ADD COLUMN IF NOT EXISTS newsletter_holds text[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS newsletter_campaigns (
  id              text        PRIMARY KEY,
  ref             text        NOT NULL UNIQUE,          -- stable issue reference, e.g. JP-2026-12-11-a1b2c3
  status          text        NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft', 'sending', 'paused', 'scheduled', 'queued', 'sent', 'canceled', 'needs_review')),
  phase           text,                                 -- while sending/paused: approved | created | submitted
  version         integer     NOT NULL DEFAULT 1,       -- draft version: every save names the version it was based on
  story_id        text        NOT NULL,
  story_version   integer     NOT NULL,                 -- published_version of the story when (re)selected
  story           jsonb       NOT NULL,                 -- the selected published revision's fields used by the email
  collection      text        NOT NULL,                 -- audience: one collection key = one Resend Topic
  subject         text        NOT NULL,
  preview_text    text        NOT NULL DEFAULT '',
  intro           text        NOT NULL DEFAULT '',
  include_image   boolean     NOT NULL DEFAULT true,
  -- Approved send snapshot: written once when the owner confirms, never changed afterwards.
  snapshot        jsonb,
  send_mode       text        CHECK (send_mode IN ('now', 'schedule')),
  scheduled_at    timestamptz,
  schedule_zone   text,
  schedule_local  text,
  attempt         integer     NOT NULL DEFAULT 0,       -- provider draft generation (a new one only after a verified cancel)
  provider_name   text,                                 -- the Broadcast name at the provider: ref#attempt (reconciliation key)
  broadcast_id    text,
  provider_status text,
  provider_checked_at timestamptz,
  previous_broadcasts text[] NOT NULL DEFAULT '{}',
  review_reason   text,
  op_id           text,                                 -- one provider operation at a time (two tabs, double clicks)
  op_until        timestamptz,
  created_by      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  approved_at     timestamptz,
  sent_at         timestamptz
);
CREATE INDEX IF NOT EXISTS newsletter_campaigns_story_idx ON newsletter_campaigns (story_id);
CREATE INDEX IF NOT EXISTS newsletter_campaigns_updated_idx ON newsletter_campaigns (updated_at DESC);

-- What happened to an issue, in order (shown as its history in the Studio). No addresses.
CREATE TABLE IF NOT EXISTS newsletter_campaign_events (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  campaign_id text        NOT NULL,
  at          timestamptz NOT NULL DEFAULT now(),
  kind        text        NOT NULL,
  detail      text
);
CREATE INDEX IF NOT EXISTS newsletter_campaign_events_idx ON newsletter_campaign_events (campaign_id, at);

-- Test emails: one row per Send-test operation, so a repeated click reuses the same provider idempotency keys.
CREATE TABLE IF NOT EXISTS newsletter_test_sends (
  op_key      text        PRIMARY KEY,
  campaign_id text        NOT NULL,
  version     integer     NOT NULL,
  recipients  integer     NOT NULL,
  outcome     text        NOT NULL,                     -- simulated | accepted | failed | unavailable
  provider_ids text[]     NOT NULL DEFAULT '{}',
  at          timestamptz NOT NULL DEFAULT now()
);
