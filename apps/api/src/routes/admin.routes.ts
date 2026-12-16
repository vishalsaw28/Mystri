import { Router } from "express";
import { z } from "zod";
import type { AdminData, Complaint } from "@mystri/shared-types";
import { getDatabasePool } from "../config/database.js";
import { transaction } from "../db/transaction.js";
import { requireAdmin, requireAuth } from "../middleware/auth.middleware.js";
import { notify } from "../services/notification.service.js";
import { workerSelect, toProfile, type WorkerRow } from "../services/worker.service.js";
import { endpoint } from "../utils/endpoint.js";
import { HttpError } from "../utils/http-error.js";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);
const uuid = z.string().uuid();

adminRouter.get(
  "/dashboard",
  endpoint(async (req): Promise<AdminData> => {
    const pool = getDatabasePool();
    const page = z.coerce.number().int().min(1).max(100000).default(1).parse(req.query.page);
    const offset = (page - 1) * 20;
    const stats = await pool.query<AdminData["stats"]>(`
    SELECT COUNT(*)::int AS workers,
      COUNT(*) FILTER (WHERE verification_status = 'submitted' AND NOT is_suspended)::int AS pending,
      (SELECT COUNT(*)::int FROM consumer_profiles) AS consumers,
      (SELECT COUNT(*)::int FROM contacts) AS contacts,
      (SELECT COUNT(*)::int FROM reports WHERE status IN ('open', 'under_review')) AS reports
    FROM workers WHERE NOT is_demo`);
    const workers = await pool.query<WorkerRow & { is_suspended: boolean }>(
      workerSelect +
        `
      WHERE NOT w.is_demo AND u.is_active
      ORDER BY (w.verification_status = 'submitted') DESC, w.updated_at DESC, w.id
      LIMIT 20 OFFSET $1`,
      [offset]
    );
    const reports = await pool.query<Complaint>(
      `
    SELECT r.id, r.reason, r.description, w.id AS "workerId", w.name AS "workerName",
           u.name AS reporter, r.created_at AS "createdAt"
    FROM reports r JOIN users u ON u.id = r.reporter_id
    JOIN users w ON r.reported_worker_id = w.id
    WHERE r.status IN ('open', 'under_review')
    ORDER BY r.created_at, r.id LIMIT 20 OFFSET $1`,
      [offset]
    );
    return {
      stats: stats.rows[0]!,
      workers: workers.rows.map((row) => ({ ...toProfile(row), suspended: row.is_suspended })),
      reports: reports.rows
    };
  })
);

adminRouter.patch(
  "/workers/:id/verify",
  endpoint(async (req) => {
    const id = uuid.parse(req.params.id);
    const status = z.enum(["verified", "unverified"]).parse(req.body?.status);
    await transaction(async (client) => {
      const result = await client.query(
        `UPDATE workers SET verification_status = $2, updated_at = NOW()
         WHERE id = $1 AND NOT is_demo AND NOT is_suspended
           AND verification_status <> $2::verification_status
           AND ($2::verification_status = 'unverified' OR profile_photo_url IS NOT NULL)`,
        [id, status]
      );
      if (!result.rowCount)
        throw new HttpError(409, "Listing already updated or missing an eligible portrait");
      await notify(client, id, status === "verified" ? "listing_approved" : "listing_declined");
    });
    return { id, status };
  })
);

adminRouter.patch(
  "/workers/:id/suspend",
  endpoint(async (req) => {
    const id = uuid.parse(req.params.id);
    const suspended = z.boolean().parse(req.body?.suspended);
    await transaction(async (client) => {
      const result = await client.query(
        `UPDATE workers SET is_suspended = $2, updated_at = NOW()
         WHERE id = $1 AND NOT is_demo AND is_suspended <> $2`,
        [id, suspended]
      );
      if (!result.rowCount) throw new HttpError(409, "Worker unavailable or already updated");
      await notify(client, id, suspended ? "listing_suspended" : "listing_reinstated");
    });
    return { id, suspended };
  })
);

adminRouter.patch(
  "/reports/:id",
  endpoint(async (req) => {
    const id = uuid.parse(req.params.id);
    const status = z.enum(["resolved", "dismissed"]).parse(req.body?.status);
    await transaction(async (client) => {
      const result = await client.query<{ reporter_id: string }>(
        `UPDATE reports SET status = $2 WHERE id = $1 AND status IN ('open', 'under_review')
         RETURNING reporter_id`,
        [id, status]
      );
      const report = result.rows[0];
      if (!report) throw new HttpError(409, "Report unavailable or already handled");
      await notify(
        client,
        report.reporter_id,
        status === "resolved" ? "report_resolved" : "report_dismissed"
      );
    });
    return { id, status };
  })
);
