-- Migration 005 requires a job reference for job events and forbids it for other events.
ALTER TABLE notifications
  DROP CONSTRAINT notifications_check,
  ADD CONSTRAINT notifications_kind_check CHECK (
    (contact_id IS NOT NULL AND kind IN (
      'contact_received', 'job_started', 'job_completed', 'job_cancelled',
      'review_received', 'job_photo_shared'
    )) OR
    (contact_id IS NULL AND kind IN (
      'listing_approved', 'listing_declined', 'listing_suspended', 'listing_reinstated',
      'report_received', 'report_resolved', 'report_dismissed'
    ))
  );

-- An upload retry or replacement must not duplicate the alert or reset its read state.
CREATE UNIQUE INDEX notifications_job_photo ON notifications (contact_id)
  WHERE kind = 'job_photo_shared';
