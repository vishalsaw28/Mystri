import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HttpError } from "../utils/http-error.js";

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (error instanceof HttpError) {
    return res.status(error.statusCode).json({ success: false, message: error.message });
  }
  if (error instanceof ZodError) {
    return res
      .status(400)
      .json({ success: false, message: error.issues[0]?.message ?? "Invalid request" });
  }
  if (
    error instanceof Error &&
    "status" in error &&
    (error.status === 413 || error.status === 400)
  ) {
    return res
      .status(error.status)
      .json({
        success: false,
        message: error.status === 413 ? "File or request too large" : "Invalid request body"
      });
  }
  console.error("API request failed", error instanceof Error ? error.name : "Unknown error");
  return res.status(500).json({ success: false, message: "Unexpected server error" });
}
