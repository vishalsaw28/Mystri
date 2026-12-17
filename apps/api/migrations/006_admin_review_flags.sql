-- Recompute on dashboard reads so old reports age out without a scheduled task.
-- This view is only used by the admin dashboard. It cannot suspend a listing.
CREATE VIEW admin_review_flags AS
SELECT reported_worker_id AS worker_id, COUNT(DISTINCT reporter_id)::int AS reporter_count
FROM reports
WHERE status IN ('open', 'under_review')
  AND created_at >= NOW() - INTERVAL '30 days'
GROUP BY reported_worker_id
HAVING COUNT(DISTINCT reporter_id) >= 3;
