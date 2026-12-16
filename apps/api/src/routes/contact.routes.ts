import { Router } from "express";
import { revealWorkerContact } from "../controllers/contact.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";

export const contactRouter = Router();

contactRouter.post("/", requireAuth, revealWorkerContact);
