-- 0001 · Content store for the Studio (milestone 3A).
-- One row per content document (story, page, settings, author, gallery pair, media entry, asset).
-- `draft` is what the owner is editing; `published` is what the public build uses. Publishing copies
-- draft → published; unpublishing sets published to NULL. Every change is kept in content_revisions.

CREATE TABLE IF NOT EXISTS content_documents (
  kind             text        NOT NULL CHECK (kind IN ('story', 'page', 'settings', 'author', 'gallery_pair', 'media_entry', 'asset')),
  id               text        NOT NULL CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  draft            jsonb       NOT NULL,
  published        jsonb,
  sort_order       integer,
  draft_updated_at timestamptz NOT NULL DEFAULT now(),
  published_at     timestamptz,
  updated_by       text,
  PRIMARY KEY (kind, id)
);

CREATE INDEX IF NOT EXISTS content_documents_published_idx ON content_documents (kind, sort_order) WHERE published IS NOT NULL;

CREATE TABLE IF NOT EXISTS content_revisions (
  revision_id bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind        text        NOT NULL,
  id          text        NOT NULL,
  action      text        NOT NULL CHECK (action IN ('import', 'save_draft', 'publish', 'unpublish', 'restore')),
  data        jsonb,
  actor       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (kind, id) REFERENCES content_documents (kind, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS content_revisions_doc_idx ON content_revisions (kind, id, created_at DESC);
