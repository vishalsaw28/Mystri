-- Only store the event and its references. Contact details stay in the job tables.
CREATE TABLE notifications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  contact_id UUID REFERENCES contacts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ,
  CHECK (
    (contact_id IS NOT NULL AND kind IN (
      'contact_received', 'job_started', 'job_completed', 'job_cancelled', 'review_received'
    )) OR
    (contact_id IS NULL AND kind IN (
      'listing_approved', 'listing_declined', 'listing_suspended', 'listing_reinstated',
      'report_received', 'report_resolved', 'report_dismissed'
    ))
  )
);

CREATE INDEX notifications_inbox ON notifications (recipient_id, id DESC);
CREATE INDEX notifications_unread ON notifications (recipient_id) WHERE read_at IS NULL;
