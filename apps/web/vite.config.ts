import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// A backend NODE_ENV=development in the shared file must not affect production builds.
const file = new URL("../../.env", import.meta.url);
const local = existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
const apiUrl = process.env.VITE_API_BASE_URL ?? local.VITE_API_BASE_URL ?? "";

export default defineConfig({
  plugins: [react()],
  define: { "import.meta.env.VITE_API_BASE_URL": JSON.stringify(apiUrl) },
  server: {
    port: 5173,
    proxy: { "/api": "http://127.0.0.1:4000" },
    strictPort: true
  }
});
