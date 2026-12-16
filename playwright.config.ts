import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./apps/web/tests",
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    ...(process.env.MYSTRI_TEST_BROWSER === "chrome" ? { channel: "chrome" } : {})
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1366, height: 900 } } },
    {
      name: "mobile",
      use: { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true }
    }
  ],
  globalSetup: "./apps/web/tests/preview.mjs"
});
