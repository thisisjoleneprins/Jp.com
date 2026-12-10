-- 0002 · Studio (milestone 3A): versioned drafts for stale-save detection, owner sessions, sign-in throttling.

-- Every saved draft gets the next version number; a save must name the version it was based on.
ALTER TABLE content_documents ADD COLUMN IF NOT EXISTS draft_version integer NOT NULL DEFAULT 1;
-- The draft version that is live (NULL while unpublished). draft_version <> published_version = unpublished changes.
ALTER TABLE content_documents ADD COLUMN IF NOT EXISTS published_version integer;
UPDATE content_documents SET published_version = draft_version WHERE published IS NOT NULL AND published_version IS NULL;

-- Server-side sessions: the cookie holds a random token, the table only its SHA-256 hash.
CREATE TABLE IF NOT EXISTS studio_sessions (
  token_hash   text        PRIMARY KEY,
  owner_key    text        NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  expires_at   timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS studio_sessions_expiry_idx ON studio_sessions (expires_at);

-- Failed sign-ins, for throttling (works across serverless instances, unlike an in-memory counter).
CREATE TABLE IF NOT EXISTS studio_login_failures (
  id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  key          text        NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS studio_login_failures_key_idx ON studio_login_failures (key, attempted_at DESC);
