import { app } from "./app.js";
import { env } from "./config/env.js";
import { runCleanupJob } from "./jobs/cleanup.job.js";

import { sendNextNotification } from "./jobs/notification.job.js";

app.listen(env.API_PORT, env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1", () => {
  console.log(`Mystri API listening on port ${env.API_PORT}`);
});

const cleanupTimer = setInterval(
  () => {
    void runCleanupJob().catch((error: unknown) => {
      console.error("Mystri cleanup job failed:", error);
    });
  },
  24 * 60 * 60 * 1000
);
cleanupTimer.unref();

const notificationTimer = setInterval(() => {
  void sendNextNotification().catch(() =>
    console.error("Could not process a contact notification")
  );
}, 3000);
notificationTimer.unref();
