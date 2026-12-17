import { fileURLToPath, URL } from "node:url";
import { preview } from "vite";

// Start and close our own server so the suite does not depend on a running dev session.
export default async function setup() {
  const server = await preview({
    root: fileURLToPath(new URL("../", import.meta.url)),
    configFile: false,
    preview: { host: "127.0.0.1", port: 4173, strictPort: true }
  });
  return async () => {
    await server.close();
  };
}
