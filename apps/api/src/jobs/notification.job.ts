import { getDatabasePool } from "../config/database.js";
import { env } from "../config/env.js";
import { sendSms } from "../services/sms.service.js";

// Claim one event atomically. A crash leaves it eligible for a later retry.
export async function sendNextNotification() {
  const pool = getDatabasePool();
  const claimed = await pool.query<{ contact_id: string; phone: string; name: string }>(`
    WITH due AS (
      SELECT contact_id FROM contact_notifications
      WHERE sent_at IS NULL AND attempts < 4 AND next_attempt_at <= NOW()
      ORDER BY next_attempt_at LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    UPDATE contact_notifications n SET attempts = attempts + 1,
      next_attempt_at = NOW() + INTERVAL '1 minute' * power(2, attempts)
    FROM due JOIN contacts c ON c.id = due.contact_id
      JOIN users worker ON worker.id = c.worker_id
      JOIN users customer ON customer.id = c.consumer_id
    WHERE n.contact_id = due.contact_id
    RETURNING n.contact_id, worker.phone, customer.name`);
  const event = claimed.rows[0];
  if (!event) return;
  if (env.OTP_DELIVERY_MODE === "console") {
    console.info("Mystri development contact notification", event.contact_id);
  } else {
    if (!env.MSG91_CONTACT_TEMPLATE_ID) throw new Error("Missing contact template");
    await sendSms(event.phone, env.MSG91_CONTACT_TEMPLATE_ID, event.name);
  }
  await pool.query("UPDATE contact_notifications SET sent_at = NOW() WHERE contact_id = $1", [
    event.contact_id
  ]);
}
