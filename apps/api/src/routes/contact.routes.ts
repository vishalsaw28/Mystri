import { Router } from "express";
import { z } from "zod";
import { revealWorkerContact } from "../controllers/contact.controller.js";
import { getAuthContext, requireAuth } from "../middleware/auth.middleware.js";
import { imageBody } from "../middleware/image.middleware.js";
import { getJobPhoto, removeJobPhoto, saveJobPhoto } from "../services/job-photo.service.js";
import { endpoint } from "../utils/endpoint.js";

export const contactRouter = Router();

contactRouter.post("/", requireAuth, revealWorkerContact);

const jobId = z.string().uuid();
contactRouter.put(
  "/:id/photo",
  requireAuth,
  imageBody,
  endpoint(async (req, res) =>
    saveJobPhoto(getAuthContext(res).userId, jobId.parse(req.params.id), req.body)
  )
);

contactRouter.get("/:id/photo", requireAuth, (req, res, next) => {
  const id = jobId.parse(req.params.id);
  void getJobPhoto(getAuthContext(res).userId, id)
    .then((bytes) => res.type("image/webp").send(bytes))
    .catch(next);
});

contactRouter.delete(
  "/:id/photo",
  requireAuth,
  endpoint(async (req, res) =>
    removeJobPhoto(getAuthContext(res).userId, jobId.parse(req.params.id))
  )
);
