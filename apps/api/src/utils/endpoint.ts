import type { Request, RequestHandler, Response } from "express";
import { ok } from "./http.js";

// Express 4 needs rejected promises forwarded to the shared error handler.
export function endpoint<T>(handler: (req: Request, res: Response) => Promise<T>): RequestHandler {
  return (req, res, next) => {
    void handler(req, res)
      .then((data) => ok(res, "OK", data))
      .catch(next);
  };
}
