import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { v2 as cloudinary } from "cloudinary";
import { env } from "../config/env.js";
import { getDatabasePool } from "../config/database.js";
import { HttpError } from "../utils/http-error.js";

export const localMedia = fileURLToPath(new URL("../../.mystri-media/", import.meta.url));
const useCloud = Boolean(
  env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
);
if (useCloud) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME!,
    api_key: env.CLOUDINARY_API_KEY!,
    api_secret: env.CLOUDINARY_API_SECRET!,
    secure: true
  });
}

export async function processImage(buffer: Buffer, portrait: boolean) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new HttpError(415, "Choose a JPEG, PNG or WebP image");
  }
  try {
    const image = sharp(buffer, { limitInputPixels: 25_000_000 });
    const info = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(info.format) || (info.pages ?? 1) > 1) {
      throw new Error("Unsupported format");
    }
    const size = portrait ? 400 : 1000;
    return await image
      .rotate()
      .resize(size, size, { fit: portrait ? "cover" : "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new HttpError(415, "Choose a valid JPEG, PNG or WebP up to 25 megapixels");
  }
}

async function storeImage(data: Buffer) {
  const id = randomUUID();
  if (useCloud) {
    const file = await cloudinary.uploader.upload(
      "data:image/webp;base64," + data.toString("base64"),
      {
        public_id: "mystri/" + id,
        overwrite: false,
        resource_type: "image"
      }
    );
    return file.secure_url;
  }
  await mkdir(localMedia, { recursive: true });
  await writeFile(join(localMedia, id + ".webp"), data, { flag: "wx" });
  return env.API_BASE_URL + "/media/" + id + ".webp";
}

async function discard(url: string) {
  const id = /\/([a-f0-9-]{36})\.webp$/.exec(url)?.[1];
  if (!id) return;
  try {
    if (useCloud) await cloudinary.uploader.destroy("mystri/" + id, { invalidate: true });
    else await unlink(join(localMedia, id + ".webp"));
  } catch {
    console.warn("Media cleanup failed", id);
  }
}

export async function addPhoto(userId: string, data: Buffer, portrait: boolean) {
  const pool = getDatabasePool();
  const current = await pool.query<{ profile_photo_url: string | null; count: number }>(
    "SELECT profile_photo_url, cardinality(work_photo_urls) AS count FROM workers WHERE id = $1 AND NOT is_suspended",
    [userId]
  );
  const row = current.rows[0];
  if (!row) throw new HttpError(404, "Create a worker profile first");
  if (!portrait && row.count >= 5) throw new HttpError(409, "You can add up to five work photos");
  const url = await storeImage(await processImage(data, portrait));
  try {
    const saved = portrait
      ? await pool.query(
          `UPDATE workers SET profile_photo_url = $2, verification_status = 'submitted', updated_at = NOW()
          WHERE id = $1 AND NOT is_suspended AND profile_photo_url IS NOT DISTINCT FROM $3`,
          [userId, url, row.profile_photo_url]
        )
      : await pool.query(
          `UPDATE workers SET work_photo_urls = array_append(work_photo_urls, $2), verification_status = 'submitted', updated_at = NOW()
          WHERE id = $1 AND NOT is_suspended AND cardinality(work_photo_urls) < 5`,
          [userId, url]
        );
    if (!saved.rowCount) throw new HttpError(409, "Photos changed. Reload this profile.");
  } catch (error) {
    await discard(url);
    throw error;
  }
  if (portrait && row.profile_photo_url) await discard(row.profile_photo_url);
  return { url };
}

export async function removeWorkPhoto(userId: string, url: string) {
  const result = await getDatabasePool().query(
    `
    UPDATE workers SET work_photo_urls = array_remove(work_photo_urls, $2), updated_at = NOW()
    WHERE id = $1 AND NOT is_suspended AND $2 = ANY(work_photo_urls)`,
    [userId, url]
  );
  if (!result.rowCount) throw new HttpError(404, "Photo not found");
  await discard(url);
  return { removed: true };
}
