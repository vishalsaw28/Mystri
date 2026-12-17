import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { normalizeIndianPhone, maskPhone } from "../src/utils/phone.js";
import { processImage } from "../src/services/photo.service.js";

test("Indian national and international numbers share a single login identity", () => {
  assert.equal(normalizeIndianPhone("90000 00001"), "+919000000001");
  assert.equal(normalizeIndianPhone("+91 (90000) 00001"), "+919000000001");
  assert.equal(maskPhone("+919000000001"), "+91******01");
  assert.throws(() => normalizeIndianPhone("0000000000"));
});

test("uploads must decode and are resized and re-encoded without metadata", async () => {
  await assert.rejects(processImage(Buffer.from("<svg/>"), true));
  await assert.rejects(processImage(Buffer.from("not a jpg"), false));
  const source = await sharp({
    create: { width: 800, height: 500, channels: 3, background: "green" }
  })
    .jpeg()
    .withMetadata()
    .toBuffer();
  const result = await sharp(await processImage(source, true)).metadata();
  assert.equal(result.format, "webp");
  assert.equal(result.width, 400);
  assert.equal(result.exif, undefined);
});
