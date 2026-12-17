import type { Response } from "express";

export function ok<T>(res: Response, message: string, data: T) {
  return res.status(200).json({
    success: true,
    message,
    data
  });
}
