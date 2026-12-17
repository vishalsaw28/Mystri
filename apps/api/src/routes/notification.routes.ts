import { Router } from "express";
import { z } from "zod";
import { getAuthContext, requireAuth } from "../middleware/auth.middleware.js";
import { countUnread, getInbox, markRead } from "../services/notification.service.js";
import { endpoint } from "../utils/endpoint.js";

// PostgreSQL bigint IDs travel as strings to preserve precision in browsers.
const id = z
  .string()
  .regex(/^[1-9]\d{0,18}$/)
  .refine((value) => value.length < 19 || value <= "9223372036854775807");
const readRequest = z.object({ ids: z.array(id).min(1).max(20) }).strict();

export const notificationRouter = Router();
notificationRouter.use(requireAuth);

notificationRouter.get(
  "/",
  endpoint(async (req, res) =>
    getInbox(getAuthContext(res).userId, id.optional().parse(req.query.before))
  )
);
notificationRouter.get(
  "/unread",
  endpoint(async (_req, res) => countUnread(getAuthContext(res).userId))
);
notificationRouter.patch(
  "/read",
  endpoint(async (req, res) =>
    markRead(getAuthContext(res).userId, readRequest.parse(req.body).ids)
  )
);
