import { Router } from "express";
import { z } from "zod";
import { transaction } from "../db/transaction.js";
import { requireAuth, getAuthContext, requireAdmin } from "../middleware/auth.middleware.js";
import {
  changeJob,
  jobsFor,
  listReviews,
  submitReview,
  hideReview
} from "../services/job.service.js";
import { endpoint } from "../utils/endpoint.js";
import { HttpError } from "../utils/http-error.js";

export const communityRouter = Router();
const id = z.string().uuid();
const page = z.coerce.number().int().min(1).max(100000).default(1);

communityRouter.get(
  "/contacts",
  requireAuth,
  endpoint(async (req, res) => ({
    jobs: await jobsFor(getAuthContext(res).userId, page.parse(req.query.page))
  }))
);

communityRouter.get(
  "/contacts/:id",
  requireAuth,
  endpoint(async (req, res) => {
    const [job] = await jobsFor(getAuthContext(res).userId, 1, id.parse(req.params.id));
    if (!job) throw new HttpError(404, "Job not found");
    return { job };
  })
);

communityRouter.patch(
  "/contacts/:id/status",
  requireAuth,
  endpoint(async (req, res) => {
    const status = z.enum(["in_progress", "completed", "cancelled"]).parse(req.body?.status);
    return changeJob(getAuthContext(res), id.parse(req.params.id), status);
  })
);

communityRouter.post(
  "/reviews",
  requireAuth,
  endpoint(async (req, res) => {
    const input = z
      .object({
        contactId: id,
        rating: z.number().int().min(1).max(5),
        reviewText: z.string().trim().max(500).optional()
      })
      .strict()
      .parse(req.body);
    return submitReview(
      getAuthContext(res).userId,
      input.contactId,
      input.rating,
      input.reviewText
    );
  })
);

communityRouter.get(
  ["/reviews/:id", "/workers/:id/reviews"],
  endpoint(async (req) => ({
    reviews: await listReviews(id.parse(req.params.id), page.parse(req.query.page))
  }))
);

communityRouter.patch(
  "/reviews/:id/hide",
  requireAuth,
  requireAdmin,
  endpoint(async (req) => hideReview(id.parse(req.params.id), z.boolean().parse(req.body?.hidden)))
);

communityRouter.post(
  "/reports",
  requireAuth,
  endpoint(async (req, res) => {
    const user = getAuthContext(res);
    if (user.role !== "consumer") throw new HttpError(403, "Only customers can report listings");
    const input = z
      .object({
        reportedWorkerId: id,
        reason: z.enum(["fake_profile", "no_show", "overcharge", "abusive", "spam", "other"]),
        description: z.string().trim().max(500).optional()
      })
      .strict()
      .parse(req.body);
    return transaction(async (client) => {
      const result = await client.query<{ id: string }>(
        `
    INSERT INTO reports (reported_worker_id, reporter_id, reason, description)
    SELECT w.id, $2, $3, $4 FROM workers w JOIN users u ON u.id = w.id
    WHERE w.id = $1 AND NOT w.is_demo AND u.is_active
      AND ((w.verification_status = 'verified' AND NOT w.is_suspended) OR EXISTS
           (SELECT FROM contacts WHERE consumer_id = $2 AND worker_id = w.id))
    ON CONFLICT DO NOTHING RETURNING id`,
        [input.reportedWorkerId, user.userId, input.reason, input.description || null]
      );
      if (!result.rowCount) throw new HttpError(409, "Listing unavailable or already reported");
      await client.query(
        `INSERT INTO notifications (recipient_id, kind)
       SELECT id, 'report_received' FROM users WHERE role = 'admin' AND is_active`
      );
      return result.rows[0]!;
    });
  })
);
