import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/error.middleware.js";
import { notFoundHandler } from "./middleware/not-found.middleware.js";
import { apiV1Router } from "./routes/index.js";

import { localMedia } from "./services/photo.service.js";

export const app = express();

app.use(helmet());
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (origin && origin !== env.WEB_BASE_URL && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    res.status(403).json({ success: false, message: "Untrusted origin" });
    return;
  }
  next();
});
app.use("/api/v1/auth", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use(
  cors({
    origin: env.WEB_BASE_URL,
    credentials: true
  })
);
if (env.NODE_ENV !== "production") {
  app.use(
    "/media",
    express.static(localMedia, {
      setHeaders(res) {
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      }
    })
  );
}
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.use("/api/v1", apiV1Router);
app.use(notFoundHandler);
app.use(errorHandler);
