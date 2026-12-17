import { getDatabasePool } from "../config/database.js";
import { transaction } from "../db/transaction.js";
import { HttpError } from "../utils/http-error.js";
import { processImage } from "./photo.service.js";

export async function saveJobPhoto(customerId: string, jobId: string, image: Buffer) {
  const pool = getDatabasePool();
  // Reject unrelated or unfinished jobs before decoding an image.
  const job = await pool.query(
    "SELECT id FROM contacts WHERE id = $1 AND consumer_id = $2 AND status = 'completed'",
    [jobId, customerId]
  );
  if (!job.rowCount) throw new HttpError(404, "Completed job not found");

  const webp = await processImage(image, false);
  if (webp.length > 1024 * 1024) {
    throw new HttpError(413, "The processed photo is too large. Choose a smaller image.");
  }
  return transaction(async (client) => {
    const result = await client.query(
      `INSERT INTO job_photos (contact_id, webp)
       SELECT id, $3 FROM contacts WHERE id = $1 AND consumer_id = $2 AND status = 'completed'
       ON CONFLICT (contact_id) DO UPDATE SET webp = EXCLUDED.webp, uploaded_at = NOW()`,
      [jobId, customerId, webp]
    );
    if (!result.rowCount) throw new HttpError(404, "Completed job not found");

    await client.query(
      `INSERT INTO notifications (recipient_id, kind, contact_id)
       SELECT worker_id, 'job_photo_shared', id FROM contacts WHERE id = $1
       ON CONFLICT (contact_id) WHERE kind = 'job_photo_shared' DO NOTHING`,
      [jobId]
    );
    return { hasPhoto: true };
  });
}

export async function getJobPhoto(userId: string, jobId: string) {
  const { rows } = await getDatabasePool().query<{ webp: Buffer }>(
    `SELECT p.webp FROM job_photos p JOIN contacts c ON c.id = p.contact_id
     WHERE c.id = $1 AND $2 IN (c.consumer_id, c.worker_id) AND c.status = 'completed'`,
    [jobId, userId]
  );
  if (!rows[0]) throw new HttpError(404, "Photo not found");
  return rows[0].webp;
}

export async function removeJobPhoto(customerId: string, jobId: string) {
  return transaction(async (client) => {
    const result = await client.query(
      `DELETE FROM job_photos p USING contacts c
       WHERE c.id = p.contact_id AND c.id = $1 AND c.consumer_id = $2`,
      [jobId, customerId]
    );
    if (!result.rowCount) throw new HttpError(404, "Photo not found");
    await client.query(
      "DELETE FROM notifications WHERE contact_id = $1 AND kind = 'job_photo_shared'",
      [jobId]
    );
    return { hasPhoto: false };
  });
}
