import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import type { SearchWorkersQuery } from "@mystri/shared-types";
import { ok } from "../utils/http.js";
import {
  autocompleteCities as findCities,
  listSkillCategories,
  searchWorkersByQuery
} from "../services/search.service.js";

const searchQuerySchema = z
  .object({
    skill: z.string().trim().min(1).max(100).optional(),
    city: z.string().trim().min(1).max(100).optional(),
    locality: z.string().trim().min(1).max(150).optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    availableOnly: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20)
  })
  .superRefine((query, context) => {
    if ((query.latitude === undefined) !== (query.longitude === undefined)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "latitude and longitude must be provided together",
        path: [query.latitude === undefined ? "latitude" : "longitude"]
      });
    }
  });

const cityQuerySchema = z.object({ q: z.string().trim().max(100).optional() });

export async function searchWorkers(req: Request, res: Response, next: NextFunction) {
  const parsed = searchQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid worker search filters",
      data: { issues: parsed.error.issues }
    });
  }

  try {
    const data = await searchWorkersByQuery(parsed.data satisfies SearchWorkersQuery);
    return ok(res, "Workers found", data);
  } catch (error) {
    return next(error);
  }
}

export async function listSkills(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await listSkillCategories();
    return ok(res, "Skill categories found", data);
  } catch (error) {
    return next(error);
  }
}

export async function autocompleteCities(req: Request, res: Response, next: NextFunction) {
  const parsed = cityQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid city search query",
      data: { issues: parsed.error.issues }
    });
  }

  try {
    const data = await findCities(parsed.data.q);
    return ok(res, "Cities found", data);
  } catch (error) {
    return next(error);
  }
}
