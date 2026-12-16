import express, { Router, type RequestHandler } from "express";
import { z } from "zod";
import { getWorkerById, registerWorker, updateWorker } from "../controllers/worker.controller.js";
import { getAuthContext, requireAuth } from "../middleware/auth.middleware.js";
import { addPhoto, removeWorkPhoto } from "../services/photo.service.js";
import { getWorkerProfile, updateWorkerProfile } from "../services/worker.service.js";
import { endpoint } from "../utils/endpoint.js";

export const workerRouter = Router();
const owner: RequestHandler = (req, res, next) => {
  const user = getAuthContext(res);
  if (user.role !== "worker" || req.params.id !== user.userId) {
    res.status(403).json({ success: false, message: "You can only edit your own profile" });
    return;
  }
  next();
};

workerRouter.post("/register", requireAuth, registerWorker);
workerRouter.get(
  "/me",
  requireAuth,
  endpoint(async (_req, res) => ({
    profile: await getWorkerProfile(getAuthContext(res).userId, true)
  }))
);
workerRouter.get("/:id", getWorkerById);
workerRouter.patch("/:id", requireAuth, updateWorker);
workerRouter.patch(
  "/:id/availability",
  requireAuth,
  owner,
  endpoint(async (req, res) => {
    const availabilityStatus = z
      .enum(["available", "tomorrow", "unavailable"])
      .parse(req.body?.availabilityStatus);
    return {
      profile: await updateWorkerProfile(getAuthContext(res).userId, { availabilityStatus })
    };
  })
);

workerRouter.post(
  "/:id/photos",
  requireAuth,
  owner,
  express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "5mb", inflate: false }),
  endpoint(async (req, res) => {
    const kind = z.enum(["portrait", "work"]).parse(req.query.kind);
    return addPhoto(getAuthContext(res).userId, req.body, kind === "portrait");
  })
);
workerRouter.delete(
  "/:id/photos",
  requireAuth,
  owner,
  endpoint(async (req, res) =>
    removeWorkPhoto(getAuthContext(res).userId, z.string().url().max(2048).parse(req.body?.url))
  )
);
