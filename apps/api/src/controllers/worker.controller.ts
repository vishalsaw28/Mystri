import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { getAuthContext } from "../middleware/auth.middleware.js";
import {
  createOrReplaceWorkerProfile,
  getWorkerProfile,
  updateWorkerProfile
} from "../services/worker.service.js";
import { ok } from "../utils/http.js";

const workerFields = {
  skillCategory: z.string().trim().min(2).max(50),
  skillTags: z.array(z.string().trim().min(1).max(40)).max(20),
  yearsExperience: z.number().int().min(0).max(60),
  city: z.string().trim().min(2).max(100),
  locality: z.string().trim().min(1).max(150).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  dailyRateInr: z.number().int().min(0).max(1_000_000).optional(),
  hourlyRateInr: z.number().int().min(0).max(1_000_000).optional(),
  availabilityStatus: z.enum(["available", "tomorrow", "unavailable"]),
  bio: z.string().trim().max(300).optional()
};

const createWorkerSchema = z
  .object({
    ...workerFields,
    skillTags: workerFields.skillTags.default([]),
    availabilityStatus: workerFields.availabilityStatus.default("available")
  })
  .strict()
  .superRefine(validateCoordinates);

const patchWorkerSchema = z
  .object(workerFields)
  .partial()
  .strict()
  .superRefine(validateCoordinates);
const idSchema = z.string().uuid();

function validateCoordinates(
  value: { latitude?: number | undefined; longitude?: number | undefined },
  context: z.RefinementCtx
) {
  if ((value.latitude === undefined) !== (value.longitude === undefined)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "latitude and longitude must be provided together",
      path: [value.latitude === undefined ? "latitude" : "longitude"]
    });
  }
}

function validationError(res: Response, issues: z.ZodIssue[]) {
  const first = issues[0];
  const message = first ? first.path.join(".") + " " + first.message : "Invalid worker profile";
  return res.status(400).json({ success: false, message: message.trim(), data: { issues } });
}

export async function registerWorker(req: Request, res: Response, next: NextFunction) {
  const context = getAuthContext(res);
  if (context.role !== "worker") {
    return res
      .status(403)
      .json({ success: false, message: "Choose the worker role to create a worker profile" });
  }

  const parsed = createWorkerSchema.safeParse(req.body);
  if (!parsed.success) {
    return validationError(res, parsed.error.issues);
  }

  try {
    const profile = await createOrReplaceWorkerProfile(context.userId, parsed.data);
    return ok(res, "Worker profile saved", { profile });
  } catch (error) {
    return next(error);
  }
}

export async function getWorkerById(req: Request, res: Response, next: NextFunction) {
  const parsedId = idSchema.safeParse(req.params.id);
  if (!parsedId.success) {
    return res.status(400).json({ success: false, message: "Invalid worker ID" });
  }

  try {
    const profile = await getWorkerProfile(parsedId.data);
    return ok(res, "Worker profile found", { profile });
  } catch (error) {
    return next(error);
  }
}

export async function updateWorker(req: Request, res: Response, next: NextFunction) {
  const context = getAuthContext(res);
  const parsedId = idSchema.safeParse(req.params.id);
  if (!parsedId.success) {
    return res.status(400).json({ success: false, message: "Invalid worker ID" });
  }
  if (context.role !== "worker" || context.userId !== parsedId.data) {
    return res
      .status(403)
      .json({ success: false, message: "You can only update your own worker profile" });
  }

  const parsed = patchWorkerSchema.safeParse(req.body);
  if (!parsed.success) {
    return validationError(res, parsed.error.issues);
  }

  try {
    const profile = await updateWorkerProfile(context.userId, parsed.data);
    return ok(res, "Worker profile updated", { profile });
  } catch (error) {
    return next(error);
  }
}
