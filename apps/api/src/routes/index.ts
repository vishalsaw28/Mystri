import { Router } from "express";
import { checkDatabaseConnection } from "../config/database.js";
import { authRouter } from "./auth.routes.js";
import { contactRouter } from "./contact.routes.js";
import { searchRouter } from "./search.routes.js";
import { workerRouter } from "./worker.routes.js";

import { communityRouter } from "./community.routes.js";
import { adminRouter } from "./admin.routes.js";
import { notificationRouter } from "./notification.routes.js";

const router = Router();

router.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Mystri API is running",
    data: {
      uptimeSeconds: process.uptime()
    }
  });
});

router.get("/health/ready", async (_req, res) => {
  try {
    await checkDatabaseConnection();
    return res.status(200).json({
      success: true,
      message: "Mystri API and database are ready"
    });
  } catch {
    return res.status(503).json({
      success: false,
      message: "Database is not ready"
    });
  }
});

router.use("/auth", authRouter);
router.use("/contacts", contactRouter);
router.use("/workers", workerRouter);
router.use("/search", searchRouter);
router.use("/admin", adminRouter);
router.use("/notifications", notificationRouter);
router.use(communityRouter);

export { router as apiV1Router };
