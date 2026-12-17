import { Router } from "express";
import {
  completeProfile,
  getCurrentProfile,
  logout,
  refreshToken,
  sendOtp,
  verifyOtp
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";

export const authRouter = Router();

authRouter.post("/send-otp", sendOtp);
authRouter.post("/verify-otp", verifyOtp);
authRouter.post("/refresh", refreshToken);
authRouter.post("/logout", logout);
authRouter.get("/me", requireAuth, getCurrentProfile);
authRouter.post("/profile", requireAuth, completeProfile);
