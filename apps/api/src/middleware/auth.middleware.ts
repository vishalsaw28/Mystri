import type { NextFunction, Request, Response } from "express";
import type { AuthContext } from "../services/auth.service.js";
import { getUserById, verifyAccessToken } from "../services/auth.service.js";

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  res.set("Cache-Control", "no-store");
  const authorization = req.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({ success: false, message: "Sign in to continue" });
    return;
  }

  const context = await verifyAccessToken(authorization.slice("Bearer ".length)).catch(() => null);
  if (!context) {
    res.status(401).json({ success: false, message: "Your session is invalid or expired" });
    return;
  }
  try {
    const user = await getUserById(context.userId);
    res.locals.auth = {
      userId: user.id,
      role: user.role,
      profileCompleted: user.profileCompleted
    } satisfies AuthContext;
    next();
  } catch (error) {
    next(error);
  }
}

export function getAuthContext(res: Response): AuthContext {
  return res.locals.auth as AuthContext;
}

export function requireAdmin(_req: Request, res: Response, next: NextFunction) {
  if (getAuthContext(res).role !== "admin") {
    res.status(403).json({ success: false, message: "Administrator access required" });
    return;
  }
  next();
}
