import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";

const assets = (await readdir("dist/assets")).map((file) => "/assets/" + file);
const template = await readFile("public/sw.js", "utf8");
const html = await readFile("dist/index.html", "utf8");
const version = createHash("sha256")
  .update(template + html + assets.join())
  .digest("hex")
  .slice(0, 12);
await writeFile(
  "dist/sw.js",
  template
    .replace("BUILD_HASH", version)
    .replace("/* ASSETS */", assets.map((file) => JSON.stringify(file)).join(","))
);
