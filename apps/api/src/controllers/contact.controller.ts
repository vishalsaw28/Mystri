import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { getAuthContext } from "../middleware/auth.middleware.js";
import { createContact } from "../services/contact.service.js";
import { ok } from "../utils/http.js";

const createContactSchema = z.object({
  workerId: z.string().uuid(),
  contactMethod: z.enum(["phone", "whatsapp"]),
  jobDescription: z.string().trim().max(500).optional()
});

export async function revealWorkerContact(req: Request, res: Response, next: NextFunction) {
  res.setHeader("Cache-Control", "no-store");
  const context = getAuthContext(res);
  if (context.role !== "consumer" || !context.profileCompleted) {
    return res
      .status(403)
      .json({ success: false, message: "Sign in with a consumer profile to contact workers" });
  }

  const parsed = createContactSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid contact request",
      data: { issues: parsed.error.issues }
    });
  }

  try {
    const contact = await createContact(context.userId, parsed.data);
    return ok(res, "Worker contact details revealed", { contact });
  } catch (error) {
    return next(error);
  }
}
