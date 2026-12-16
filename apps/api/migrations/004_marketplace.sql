-- One review per side of a completed job, even for simultaneous requests.
CREATE UNIQUE INDEX reviews_contact_direction ON reviews (contact_id, direction);
CREATE UNIQUE INDEX reports_one_open_per_person ON reports (reporter_id, reported_worker_id)
  WHERE status IN ('open', 'under_review');
CREATE INDEX workers_area ON workers (lower(city), lower(skill_category)) WHERE NOT is_suspended;

ALTER TABLE workers ALTER COLUMN verification_status SET DEFAULT 'submitted';
UPDATE workers SET verification_status = 'submitted'
  WHERE NOT is_demo AND verification_status = 'unverified';

-- Persist the event in the same transaction as its contact. No phone or message is copied here.
CREATE TABLE contact_notifications (
  contact_id UUID PRIMARY KEY REFERENCES contacts(id) ON DELETE CASCADE,
  attempts SMALLINT NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ
);
CREATE INDEX notifications_due ON contact_notifications(next_attempt_at)
  WHERE sent_at IS NULL AND attempts < 4;
