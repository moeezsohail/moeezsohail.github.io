-- Restricted films only: public ones stay in content/media/manifest.json.
CREATE TABLE films (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

-- Visibility belongs to the edition; nothing is inherited from the film.
CREATE TABLE editions (
  id TEXT PRIMARY KEY, -- "<film>/<edition>"
  film_id TEXT NOT NULL REFERENCES films (id),
  visibility TEXT NOT NULL CHECK (visibility IN ('unlisted', 'private')),
  source_sha256 TEXT NOT NULL,
  variants TEXT NOT NULL, -- JSON: name -> { key, size }
  created_at TEXT NOT NULL
);

-- Only a token's SHA-256 is kept, so this table cannot reveal a link.
CREATE TABLE links (
  id TEXT PRIMARY KEY,
  edition_id TEXT NOT NULL REFERENCES editions (id),
  token_sha256 TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL DEFAULT '',
  expires_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);
