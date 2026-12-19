-- Trigram indexes make "contains" search (LIKE '%term%') fast.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE contacts (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  first_name  TEXT NOT NULL CHECK (length(first_name) BETWEEN 1 AND 100),
  last_name   TEXT NOT NULL CHECK (length(last_name) BETWEEN 1 AND 100),
  -- UNIQUE allows many NULLs, which is exactly "unique when present".
  email       TEXT UNIQUE CHECK (email = lower(email)),
  phone       TEXT,
  company     TEXT,
  -- Optimistic locking: every update must name the version it read, then adds one.
  version     INTEGER NOT NULL DEFAULT 1,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Stored so "sort by name" is a plain index scan. "C" collation = simple byte order.
  sort_name   TEXT COLLATE "C"
              GENERATED ALWAYS AS (lower(first_name || ' ' || last_name)) STORED,

  -- Everything the search box looks at: name, email and the digits of the phone.
  search_text TEXT GENERATED ALWAYS AS (
                lower(first_name || ' ' || last_name || ' ' || coalesce(email, ''))
                || ' ' || coalesce(regexp_replace(phone, '\D', '', 'g'), '')
              ) STORED
);

-- One index per sort order. "id" breaks ties so cursor pagination never skips a row.
CREATE INDEX contacts_sort_name_idx  ON contacts (sort_name, id);
CREATE INDEX contacts_created_at_idx ON contacts (created_at, id);

-- Search by name, email or phone.
CREATE INDEX contacts_search_trgm_idx ON contacts USING gin (search_text gin_trgm_ops);

-- Company filter is a case-insensitive "starts with". text_pattern_ops lets LIKE 'acme%' use it.
CREATE INDEX contacts_company_idx ON contacts (lower(company) text_pattern_ops);

CREATE TABLE tags (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 30),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- "VIP" and "vip" are the same tag.
CREATE UNIQUE INDEX tags_name_unique ON tags (lower(name));

CREATE TABLE contact_tags (
  contact_id BIGINT NOT NULL REFERENCES contacts (id) ON DELETE CASCADE,
  tag_id     BIGINT NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- The primary key answers "which tags does this contact have?" and blocks duplicates.
  PRIMARY KEY (contact_id, tag_id)
);

-- The reverse direction: "which contacts have this tag?" (the tag filter).
CREATE INDEX contact_tags_tag_idx ON contact_tags (tag_id, contact_id);

CREATE TABLE activities (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  contact_id BIGINT NOT NULL REFERENCES contacts (id) ON DELETE CASCADE,
  type       TEXT NOT NULL CHECK (type IN ('CONTACT_UPDATED', 'TAG_ADDED', 'TAG_REMOVED')),
  details    JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- "Recent activity for this contact", newest first.
CREATE INDEX activities_contact_idx ON activities (contact_id, id DESC);
