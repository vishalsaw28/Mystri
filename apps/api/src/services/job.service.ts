import type { Job, Review } from "@mystri/shared-types";
import type { PoolClient } from "pg";
import { getDatabasePool } from "../config/database.js";
import { transaction } from "../db/transaction.js";
import { HttpError } from "../utils/http-error.js";
import type { AuthContext } from "./auth.service.js";
import { notify } from "./notification.service.js";

export async function jobsFor(userId: string, page: number, contactId?: string) {
  const result = await getDatabasePool().query<Job>(
    `
    SELECT c.id, c.worker_id AS "workerId", w.name AS "workerName", u.name AS "consumerName",
           c.job_description AS description, c.contacted_at AS "contactedAt", c.status,
           EXISTS (SELECT FROM job_photos WHERE contact_id = c.id) AS "hasPhoto",
           EXISTS (SELECT FROM reviews WHERE contact_id = c.id AND reviewer_id = $1) AS reviewed
    FROM contacts c
    JOIN users w ON w.id = c.worker_id JOIN users u ON u.id = c.consumer_id
    WHERE $1 IN (c.consumer_id, c.worker_id) AND ($2::uuid IS NULL OR c.id = $2)
    ORDER BY c.contacted_at DESC, c.id LIMIT 20 OFFSET $3`,
    [userId, contactId, (page - 1) * 20]
  );
  return result.rows;
}

export async function changeJob(
  user: AuthContext,
  id: string,
  status: "in_progress" | "completed" | "cancelled"
) {
  if (
    (status === "in_progress" && user.role !== "worker") ||
    (status === "completed" && user.role !== "consumer")
  ) {
    throw new HttpError(
      403,
      "Only the worker can start work and only the customer can confirm completion"
    );
  }

  return transaction(async (client) => {
    const result = await client.query<{ recipient: string }>(
      `
    UPDATE contacts SET status = $3::contact_status,
      completed_at = CASE WHEN $3::contact_status = 'completed' THEN NOW() END
    WHERE id = $1 AND $2 IN (consumer_id, worker_id)
      AND ((status = 'initiated' AND $3::contact_status IN ('in_progress', 'cancelled'))
        OR (status = 'in_progress' AND $3::contact_status IN ('completed', 'cancelled')))
    RETURNING CASE WHEN worker_id = $2 THEN consumer_id ELSE worker_id END AS recipient`,
      [id, user.userId, status]
    );
    const job = result.rows[0];
    if (!job) throw new HttpError(409, "This job cannot be updated");
    const events = {
      in_progress: "job_started",
      completed: "job_completed",
      cancelled: "job_cancelled"
    } as const;
    await notify(client, job.recipient, events[status], id);
    return { id, status };
  });
}

// Serialize edits to a worker's rating so concurrent jobs cannot lose an update.
async function recalculate(client: PoolClient, workerId: string) {
  await client.query("SELECT id FROM workers WHERE id = $1 FOR UPDATE", [workerId]);
  await client.query(
    `
    UPDATE workers SET (rating_avg, total_reviews) = (
      SELECT COALESCE(AVG(rating), 0), COUNT(*) FROM reviews
      WHERE reviewee_id = $1 AND direction = 'consumer_to_worker' AND NOT is_hidden
    ) WHERE id = $1`,
    [workerId]
  );
}

export async function submitReview(
  userId: string,
  contactId: string,
  rating: number,
  text?: string
) {
  return transaction(async (client) => {
    const result = await client.query<{ worker_id: string; consumer_id: string }>(
      `
      SELECT worker_id, consumer_id FROM contacts
      WHERE id = $1 AND status = 'completed' AND $2 IN (consumer_id, worker_id)
      FOR UPDATE`,
      [contactId, userId]
    );
    const job = result.rows[0];
    if (!job) throw new HttpError(403, "You can only review your completed jobs");
    const fromCustomer = userId === job.consumer_id;
    const saved = await client.query<{ id: string }>(
      `
      INSERT INTO reviews (contact_id, reviewer_id, reviewee_id, direction, rating, review_text)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (contact_id, direction) DO NOTHING RETURNING id`,
      [
        contactId,
        userId,
        fromCustomer ? job.worker_id : job.consumer_id,
        fromCustomer ? "consumer_to_worker" : "worker_to_consumer",
        rating,
        text || null
      ]
    );
    if (!saved.rowCount) throw new HttpError(409, "You have already reviewed this job");
    await client.query(
      fromCustomer
        ? "UPDATE contacts SET worker_rated = TRUE WHERE id = $1"
        : "UPDATE contacts SET consumer_rated = TRUE WHERE id = $1",
      [contactId]
    );
    if (fromCustomer) await recalculate(client, job.worker_id);
    await notify(
      client,
      fromCustomer ? job.worker_id : job.consumer_id,
      "review_received",
      contactId
    );
    return saved.rows[0]!;
  });
}

export async function hideReview(id: string, hidden: boolean) {
  return transaction(async (client) => {
    const result = await client.query<{ reviewee_id: string }>(
      "UPDATE reviews SET is_hidden = $2 WHERE id = $1 RETURNING reviewee_id",
      [id, hidden]
    );
    if (!result.rows[0]) throw new HttpError(404, "Review not found");
    await recalculate(client, result.rows[0].reviewee_id);
    return { id, hidden };
  });
}

export async function listReviews(workerId: string, page: number) {
  const result = await getDatabasePool().query<Review>(
    `
    SELECT r.id, split_part(u.name, ' ', 1) AS name, r.rating, r.review_text AS text,
           r.created_at AS "createdAt"
    FROM reviews r JOIN users u ON u.id = r.reviewer_id
    JOIN workers w ON w.id = r.reviewee_id JOIN users owner ON owner.id = w.id
    WHERE w.id = $1 AND NOT r.is_hidden AND NOT w.is_suspended AND owner.is_active
      AND w.verification_status = 'verified' AND r.direction = 'consumer_to_worker'
    ORDER BY r.created_at DESC, r.id LIMIT 20 OFFSET $2`,
    [workerId, (page - 1) * 20]
  );
  return result.rows;
}
