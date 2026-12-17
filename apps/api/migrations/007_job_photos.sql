-- One small, private completion photo per job. Public profile media uses separate storage.
CREATE TABLE job_photos (
  contact_id UUID PRIMARY KEY REFERENCES contacts(id) ON DELETE CASCADE,
  webp BYTEA NOT NULL CHECK (octet_length(webp) BETWEEN 1 AND 1048576),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
