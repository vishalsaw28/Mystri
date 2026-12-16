import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import {
  completeUserProfile,
  getUserById,
  requestOtp,
  revokeRefreshToken,
  rotateRefreshToken,
  verifyOtp as verifyOtpCode
} from "../services/auth.service.js";
import { getAuthContext } from "../middleware/auth.middleware.js";
import { ok } from "../utils/http.js";
import { normalizeIndianPhone } from "../utils/phone.js";
import { env } from "../config/env.js";

const phoneSchema = z.object({ phone: z.string().trim().min(8).max(24) });
const verifySchema = phoneSchema.extend({
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit OTP")
});
const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .refine((value) => !/[\u0000-\u001F\u007F]/.test(value), "Enter a valid name"),
  role: z.enum(["worker", "consumer"])
});

const REFRESH_COOKIE = "mystri_refresh";
const REFRESH_COOKIE_PATH = "/api/v1/auth";
const REFRESH_COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: REFRESH_COOKIE_PATH,
    maxAge: REFRESH_COOKIE_MAX_AGE_MS
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: REFRESH_COOKIE_PATH
  });
}

function validationError(res: Response, issues: z.ZodIssue[]) {
  return res.status(400).json({ success: false, message: "Invalid request", data: { issues } });
}

export async function sendOtp(req: Request, res: Response, next: NextFunction) {
  const parsed = phoneSchema.safeParse(req.body);
  if (!parsed.success) {
    return validationError(res, parsed.error.issues);
  }

  try {
    const phone = normalizeIndianPhone(parsed.data.phone);
    const data = await requestOtp(phone, req.ip ?? "unknown");
    return ok(res, "OTP sent", data);
  } catch (error) {
    return next(error);
  }
}

export async function verifyOtp(req: Request, res: Response, next: NextFunction) {
  const parsed = verifySchema.safeParse(req.body);
  if (!parsed.success) {
    return validationError(res, parsed.error.issues);
  }

  try {
    const phone = normalizeIndianPhone(parsed.data.phone);
    const result = await verifyOtpCode(phone, parsed.data.code);
    setRefreshCookie(res, result.refreshToken);
    return ok(res, "Phone verified", { user: result.user, accessToken: result.accessToken });
  } catch (error) {
    return next(error);
  }
}

export async function refreshToken(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (typeof token !== "string" || token.length < 40) {
    clearRefreshCookie(res);
    return res.status(401).json({ success: false, message: "Session expired. Sign in again" });
  }

  try {
    const result = await rotateRefreshToken(token);
    setRefreshCookie(res, result.refreshToken);
    return ok(res, "Session refreshed", { user: result.user, accessToken: result.accessToken });
  } catch (error) {
    return next(error);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[REFRESH_COOKIE];
  try {
    await revokeRefreshToken(typeof token === "string" ? token : undefined);
    clearRefreshCookie(res);
    return ok(res, "Signed out", {});
  } catch (error) {
    return next(error);
  }
}

export async function completeProfile(req: Request, res: Response, next: NextFunction) {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) {
    return validationError(res, parsed.error.issues);
  }

  try {
    const result = await completeUserProfile(
      getAuthContext(res).userId,
      parsed.data.name,
      parsed.data.role
    );
    return ok(res, "Profile setup complete", result);
  } catch (error) {
    return next(error);
  }
}

export async function getCurrentProfile(_req: Request, res: Response, next: NextFunction) {
  try {
    const user = await getUserById(getAuthContext(res).userId);
    return ok(res, "Profile found", { user });
  } catch (error) {
    return next(error);
  }
}
