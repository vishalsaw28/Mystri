import type { QueryResultRow } from "pg";
import type { ContactMethod } from "@mystri/shared-types";
import { getDatabasePool } from "../config/database.js";
import { HttpError } from "../utils/http-error.js";
import { notify } from "./notification.service.js";

const DAILY_CONTACT_LIMIT = 10;

interface CreatedContactRow extends QueryResultRow {
  id: string;
  worker_id: string;
  contact_method: ContactMethod;
  contacted_at: Date;
}

export interface CreateContactInput {
  workerId: string;
  contactMethod: Exclude<ContactMethod, "chat">;
  jobDescription?: string | undefined;
}

export async function createContact(consumerId: string, input: CreateContactInput) {
  const client = await getDatabasePool().connect();

  try {
    await client.query("BEGIN");

    const consumer = await client.query<{ id: string }>(
      "SELECT cp.id FROM consumer_profiles AS cp JOIN users AS u ON u.id = cp.id WHERE cp.id = $1 AND u.role = 'consumer' AND u.profile_completed = TRUE AND u.is_active = TRUE FOR UPDATE OF cp",
      [consumerId]
    );
    if (!consumer.rows[0]) {
      throw new HttpError(403, "Complete consumer account setup before contacting workers");
    }

    if (consumerId === input.workerId) {
      throw new HttpError(400, "You cannot contact your own profile");
    }

    const worker = await client.query<{
      id: string;
      name: string;
      phone: string;
      is_demo: boolean;
    }>(
      "SELECT w.id, u.name, u.phone, w.is_demo FROM workers AS w JOIN users AS u ON u.id = w.id WHERE w.id = $1 AND u.role = 'worker' AND u.is_active = TRUE AND w.is_suspended = FALSE AND (w.verification_status = 'verified' OR w.is_demo) FOR UPDATE OF w",
      [input.workerId]
    );
    if (!worker.rows[0]) {
      throw new HttpError(404, "Worker profile not found");
    }
    if (worker.rows[0].is_demo) {
      throw new HttpError(409, "This sample profile is for preview only and cannot be contacted");
    }

    const dailyCount = await client.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM contacts WHERE consumer_id = $1 AND contacted_at >= (date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata')",
      [consumerId]
    );
    if ((dailyCount.rows[0]?.count ?? 0) >= DAILY_CONTACT_LIMIT) {
      throw new HttpError(429, "You have reached today's contact limit. Please try again tomorrow");
    }

    const result = await client.query<CreatedContactRow>(
      "INSERT INTO contacts (worker_id, consumer_id, contact_method, job_description) VALUES ($1, $2, $3, $4) RETURNING id, worker_id, consumer_id, contact_method, contacted_at",
      [input.workerId, consumerId, input.contactMethod, input.jobDescription?.trim() || null]
    );
    const contact = result.rows[0]!;
    await client.query("INSERT INTO contact_notifications (contact_id) VALUES ($1)", [contact.id]);
    await notify(client, contact.worker_id, "contact_received", contact.id);
    await client.query("COMMIT");

    return {
      id: contact.id,
      workerId: contact.worker_id,
      workerName: worker.rows[0].name,
      workerPhone: worker.rows[0].phone,
      contactMethod: contact.contact_method,
      contactedAt: contact.contacted_at.toISOString()
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
