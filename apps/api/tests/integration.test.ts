import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir, unlink } from "node:fs/promises";
import { join, basename } from "node:path";
import test from "node:test";
import { Pool } from "pg";
import sharp from "sharp";
import type { AdminData, InboxItem } from "@mystri/shared-types";

// Only touch a throwaway schema on a local database. Never deliver real SMS or upload externally.
const url = new URL(
  process.env.TEST_POSTGRES_URL ?? "postgres://postgres:postgres@127.0.0.1:5432/mystri"
);
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
const schema = "test_" + randomUUID().replaceAll("-", "");
const pool = new Pool({ connectionString: url.href });
url.searchParams.set("options", "-c search_path=" + schema + ",public");
Object.assign(process.env, {
  NODE_ENV: "test",
  POSTGRES_URL: url.href,
  REDIS_URL: "redis://127.0.0.1:6379",
  OTP_DELIVERY_MODE: "console",
  CLOUDINARY_CLOUD_NAME: "",
  CLOUDINARY_API_KEY: "",
  CLOUDINARY_API_SECRET: ""
});
const { app } = await import("../src/app.js");
const { getDatabasePool, closeDatabaseConnection } = await import("../src/config/database.js");
const { redis } = await import("../src/services/rate-limit.service.js");
const { localMedia } = await import("../src/services/photo.service.js");
const { sendNextNotification } = await import("../src/jobs/notification.job.js");

test("Mystri marketplace", async (t) => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis");
  await pool.query("CREATE EXTENSION IF NOT EXISTS pgcrypto");
  await pool.query("CREATE SCHEMA " + schema);
  const db = getDatabasePool();
  const server = app.listen(0, "127.0.0.1");
  const files = new Set<string>();
  t.after(async () => {
    server.close();
    redis.disconnect();
    await closeDatabaseConnection();
    await pool.query("DROP SCHEMA " + schema + " CASCADE");
    await pool.end();
    for (const file of files) await unlink(file).catch(() => undefined);
  });
  for (const name of (await readdir("migrations")).filter((name) => name.endsWith(".sql")).sort()) {
    await db.query(await readFile(join("migrations", name), "utf8"));
  }
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const root = "http://127.0.0.1:" + address.port + "/api/v1";

  async function request(
    path: string,
    token = "",
    body?: unknown,
    method = body ? "POST" : "GET",
    status = 200,
    cookie = ""
  ) {
    const image = Buffer.isBuffer(body);
    const response = await fetch(root + path, {
      method,
      headers: {
        "Content-Type": image ? "image/png" : "application/json",
        Authorization: "Bearer " + token,
        Cookie: cookie
      },
      body: image ? body : JSON.stringify(body)
    });
    const json = await response.json();
    assert.equal(response.status, status, path + " " + json.message);
    if (json.data?.url) files.add(join(localMedia, basename(json.data.url)));
    return { ...json.data, cookie: response.headers.get("set-cookie")?.split(";")[0] };
  }
  async function send(phone: string) {
    const info = t.mock.method(console, "info", () => {});
    try {
      const result = await request("/auth/send-otp", "", { phone });
      assert.equal(result.code, undefined);
      const message = String(info.mock.calls[0]?.arguments[0]);
      return message.slice(-6);
    } finally {
      info.mock.restore();
    }
  }
  async function login(phone: string, role: string) {
    const code = await send(phone);
    const session = await request("/auth/verify-otp", "", { phone, code });
    await request("/auth/verify-otp", "", { phone, code }, "POST", 400);
    await request(
      "/auth/profile",
      session.accessToken,
      { name: "Test", role: "admin" },
      "POST",
      400
    );
    if (role === "admin") {
      await db.query(
        "UPDATE users SET name='Operator', role='admin', profile_completed=true WHERE id=$1",
        [session.user.id]
      );
      return request("/auth/refresh", "", {}, "POST", 200, session.cookie);
    }
    const result = await request("/auth/profile", session.accessToken, {
      name: "Test " + role,
      role
    });
    return { ...result, cookie: session.cookie };
  }
  await t.test("cross-origin writes cannot rotate or revoke a browser session", async () => {
    const response = await fetch(root + "/auth/logout", {
      method: "POST",
      headers: { Origin: "https://untrusted.example" }
    });
    assert.equal(response.status, 403);
  });

  await t.test(
    "codes expire after five incorrect attempts and sends are rate limited",
    async () => {
      const phone = "9000000009";
      const code = await send(phone);
      for (let i = 0; i < 5; i++) {
        await request(
          "/auth/verify-otp",
          "",
          { phone, code: code === "111111" ? "222222" : "111111" },
          "POST",
          400
        );
      }
      await request("/auth/verify-otp", "", { phone, code }, "POST", 400);
      await send(phone);
      await send(phone);
      await request("/auth/send-otp", "", { phone }, "POST", 429);
    }
  );

  const worker = await login("9000000001", "worker");
  const consumer = await login("9000000002", "consumer");
  const stranger = await login("9000000003", "consumer");
  const admin = await login("9000000004", "admin");
  const w = worker.accessToken,
    c = consumer.accessToken,
    a = admin.accessToken;
  const id = worker.user.id,
    profile = "/workers/" + id,
    manage = "/admin" + profile;
  const contact = { workerId: id, contactMethod: "phone" };

  await t.test("pending profiles stay private until portrait and admin approval", async () => {
    await request("/workers/register", w, {
      skillCategory: "Carpenter",
      city: "Bengaluru",
      locality: "Indiranagar",
      yearsExperience: 4,
      latitude: 12.97,
      longitude: 77.59
    });
    await request(profile, "", undefined, "GET", 404);
    await request("/contacts", c, contact, "POST", 404);
    await request("/admin/dashboard", c, undefined, "GET", 403);
    await request(manage + "/verify", a, { status: "verified" }, "PATCH", 409);
    await request(profile, c, { city: "Pune" }, "PATCH", 403);
    await request(profile, w, { verificationStatus: "verified" }, "PATCH", 400);
    const image = await sharp({
      create: { width: 32, height: 32, channels: 3, background: "green" }
    })
      .png()
      .toBuffer();
    await request(profile + "/photos?kind=portrait", w, image);
    let url = "";
    for (let i = 0; i < 5; i++) url = (await request(profile + "/photos?kind=work", w, image)).url;
    await request(profile + "/photos?kind=work", w, image, "POST", 409);
    await request(profile + "/photos", w, { url }, "DELETE");
    assert.equal((await request("/admin/dashboard", a)).workers[0].workPhotoUrls.length, 4);
    await request(manage + "/verify", a, { status: "verified" }, "PATCH");
  });

  await t.test(
    "public search never returns a login phone, availability and locations filter correctly",
    async () => {
      const path =
        "/search/workers?city=bengaluru&skill=carpenter&locality=indira&availableOnly=true&latitude=12.97&longitude=77.59";
      const result = await request(path);
      assert.equal(result.workers[0].distanceMeters, 0);
      assert.ok(!JSON.stringify(result).includes(worker.user.phone));
      assert.ok(!JSON.stringify(await request(profile)).includes(worker.user.phone));
      assert.equal((await request("/search/cities?q=ben"))[0].name, "Bengaluru");
      await request(profile + "/availability", w, { availabilityStatus: "tomorrow" }, "PATCH");
      assert.equal((await request(path)).workers.length, 0);
      await request("/contacts", "", contact, "POST", 401);
    }
  );

  await t.test(
    "only participants see jobs, both sides confirm, duplicate reviews cannot race",
    async () => {
      const result = await request("/contacts", c, contact);
      assert.equal(result.contact.workerPhone, worker.user.phone);
      const contactId = result.contact.id;
      const job = "/contacts/" + contactId;
      await request(job + "/photo", c, Buffer.from("unfinished"), "PUT", 404);
      const review = { contactId, rating: 5, reviewText: "Great work" };
      await request(job, stranger.accessToken, undefined, "GET", 404);
      await request("/reviews", c, review, "POST", 403);
      await request(job + "/status", w, { status: "in_progress" }, "PATCH");
      await request(job + "/status", stranger.accessToken, { status: "completed" }, "PATCH", 409);
      await request(job + "/status", c, { status: "completed" }, "PATCH");
      await request("/reviews", stranger.accessToken, review, "POST", 403);
      const race = await Promise.all(
        [1, 2].map(() =>
          fetch(root + "/reviews", {
            method: "POST",
            headers: { Authorization: "Bearer " + c, "Content-Type": "application/json" },
            body: JSON.stringify(review)
          })
        )
      );
      assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
      await request("/reviews", w, review);
      assert.equal((await request(profile)).profile.ratingAvg, 5);
      const reviews = await request("/reviews/" + id);
      assert.equal(reviews.reviews.length, 1);
      await request("/reviews/" + reviews.reviews[0].id + "/hide", a, { hidden: true }, "PATCH");
      assert.equal((await request(profile)).profile.totalReviews, 0);
      await sendNextNotification();
      assert.equal(
        (await db.query("SELECT FROM contact_notifications WHERE sent_at IS NOT NULL")).rowCount,
        1
      );
    }
  );

  await t.test(
    "only the customer can edit a completion photo and only job participants can see it",
    async () => {
      const job = "/contacts/" + (await request("/contacts", c)).jobs[0].id;
      const photo = job + "/photo";
      const source = await sharp({
        create: { width: 1200, height: 600, channels: 3, background: "green" }
      })
        .png()
        .withMetadata()
        .toBuffer();

      await request(photo, c, Buffer.from("invalid image"), "PUT", 415);
      await request(photo, c, Buffer.alloc(5 * 1024 * 1024 + 1), "PUT", 413);
      assert.equal((await request(job, c)).job.hasPhoto, false);
      assert.equal((await request(photo, c, source, "PUT")).hasPhoto, true);
      assert.equal((await request(job, w)).job.hasPhoto, true);
      await request(photo, "", undefined, "GET", 401);
      for (const token of [stranger.accessToken, a]) {
        await request(photo, token, undefined, "GET", 404);
      }
      for (const token of [stranger.accessToken, a, w]) {
        await request(photo, token, source, "PUT", 404);
        await request(photo, token, undefined, "DELETE", 404);
      }

      async function read(token: string) {
        const response = await fetch(root + photo, {
          headers: { Authorization: "Bearer " + token }
        });
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("cache-control"), "no-store");
        assert.equal(response.headers.get("content-type"), "image/webp");
        return Buffer.from(await response.arrayBuffer());
      }
      const saved = await read(w);
      assert.deepEqual(await read(c), saved);
      const metadata = await sharp(saved).metadata();
      assert.equal(metadata.format, "webp");
      assert.equal(metadata.width, 1000);
      assert.equal(metadata.exif, undefined);
      await request(photo, c, Buffer.from("bad replacement"), "PUT", 415);
      assert.deepEqual(await read(w), saved);
      const replacement = await sharp(source).resize(60, 30).png().toBuffer();
      await request(photo, c, replacement, "PUT");
      assert.equal((await sharp(await read(w)).metadata()).width, 60);
      assert.equal(
        (await db.query("SELECT COUNT(*)::int AS count FROM job_photos")).rows[0].count,
        1
      );
      await request(photo, c, undefined, "DELETE");
      assert.equal((await request(job, c)).job.hasPhoto, false);
      await request(photo, w, undefined, "GET", 404);
    }
  );

  await t.test("a shared photo gets one private worker alert until removal", async () => {
    const jobId = (await request("/contacts", c)).jobs[0].id;
    const photo = "/contacts/" + jobId + "/photo";
    const source = await sharp({
      create: { width: 80, height: 60, channels: 3, background: "green" }
    })
      .png()
      .toBuffer();
    async function alerts(token: string): Promise<InboxItem[]> {
      const { items } = await request("/notifications", token);
      return items.filter((item: InboxItem) => item.kind === "job_photo_shared");
    }
    const unread = async () => (await request("/notifications/unread", w)).unread;
    const initial = await unread();
    await request(photo, c, Buffer.from("invalid"), "PUT", 415);
    await request(photo, stranger.accessToken, source, "PUT", 404);
    assert.deepEqual(await alerts(w), []);

    await Promise.all([request(photo, c, source, "PUT"), request(photo, c, source, "PUT")]);
    const shared = await alerts(w);
    assert.equal(shared.length, 1);
    const item = shared[0]!;
    assert.equal(item.contactId, jobId);
    assert.equal(item.read, false);
    assert.deepEqual(Object.keys(item).sort(), ["contactId", "createdAt", "id", "kind", "read"]);
    assert.equal(await unread(), initial + 1);
    for (const token of [a, c, stranger.accessToken]) assert.deepEqual(await alerts(token), []);

    await request("/notifications/read", w, { ids: [item.id] }, "PATCH");
    const replacement = await sharp(source).resize(40).png().toBuffer();
    await request(photo, c, replacement, "PUT");
    await request(photo, w, undefined, "DELETE", 404);
    assert.deepEqual(await alerts(w), [{ ...item, read: true }]);
    assert.equal(await unread(), initial);
    await request(photo, c, undefined, "DELETE");
    assert.deepEqual(await alerts(w), []);

    await request(photo, c, source, "PUT");
    const [newAlert] = await alerts(w);
    assert.ok(newAlert && newAlert.id !== item.id && !newAlert.read);
    await request(photo, c, undefined, "DELETE");
    assert.equal(await unread(), initial);
    assert.deepEqual(await alerts(w), []);
  });

  await t.test(
    "inbox events belong to the recipient and retries do not duplicate them",
    async () => {
      const inbox = "/notifications";
      await request(inbox, "", undefined, "GET", 401);
      await request(inbox + "?before=9223372036854775808", c, undefined, "GET", 400);
      await request(inbox + "/read", c, { ids: [] }, "PATCH", 400);
      const items: InboxItem[] = (await request(inbox, w)).items;
      assert.deepEqual(
        items.map((item) => item.kind),
        ["review_received", "job_completed", "contact_received", "listing_approved"]
      );
      assert.deepEqual(
        (await request(inbox, c)).items.map((item: InboxItem) => item.kind),
        ["review_received", "job_started"]
      );
      assert.deepEqual((await request(inbox, stranger.accessToken)).items, []);
      assert.equal((await request(inbox + "/unread", w)).unread, 4);
      assert.ok(!JSON.stringify(items).includes(worker.user.phone));
      assert.ok(!JSON.stringify(items).includes("Great work"));
      const ids = items.slice(0, 2).map((item) => item.id);
      await request(inbox + "/read", stranger.accessToken, { ids }, "PATCH");
      assert.equal((await request(inbox + "/unread", w)).unread, 4);
      for (let i = 0; i < 2; i++) {
        assert.equal((await request(inbox + "/read", w, { ids }, "PATCH")).unread, 2);
      }
      assert.deepEqual(
        (await request(inbox, w)).items.map((item: InboxItem) => item.read),
        [true, true, false, false]
      );
    }
  );

  await t.test("daily reveal cap, report moderation and suspension", async () => {
    for (let i = 1; i < 10; i++) await request("/contacts", c, contact);
    await request("/contacts", c, contact, "POST", 429);
    const report = { reportedWorkerId: id, reason: "spam" };
    const saved = await request("/reports", c, report);
    await request("/reports", c, report, "POST", 409);
    assert.equal((await request("/notifications/unread", a)).unread, 1);
    assert.equal((await request("/notifications", a)).items[0].kind, "report_received");
    assert.equal((await request("/admin/dashboard", a)).stats.reports, 1);
    await request("/admin/reports/" + saved.id, a, { status: "resolved" }, "PATCH");
    assert.equal((await request("/notifications", c)).items[0].kind, "report_resolved");
    await request(manage + "/suspend", a, { suspended: true }, "PATCH");
    await request(profile, "", undefined, "GET", 404);
    await request("/contacts", stranger.accessToken, contact, "POST", 404);
    await request(manage + "/suspend", a, { suspended: false }, "PATCH");
    assert.equal((await request("/notifications", w)).items[0].kind, "listing_reinstated");
    await request(profile, w, { city: "Pune" }, "PATCH");
    await request("/workers/register", w, {
      city: "Pune",
      skillCategory: "Carpenter",
      yearsExperience: 3
    });
    assert.equal((await request("/workers/me", w)).profile.workPhotoUrls.length, 4);
    await request(profile, "", undefined, "GET", 404);
  });

  await t.test("new arrivals cannot shift or get cleared by an older inbox page", async () => {
    const token = stranger.accessToken;
    const insert = async (count: number) =>
      db.query(
        `INSERT INTO notifications (recipient_id, kind)
       SELECT $1, 'report_dismissed' FROM generate_series(1, $2::int)`,
        [stranger.user.id, count]
      );
    await insert(21);
    const first = await request("/notifications", token);
    assert.equal(first.items.length, 20);
    await insert(1);
    const ids = first.items.map((item: InboxItem) => item.id);
    const second = await request("/notifications?before=" + first.nextBefore, token);
    assert.equal(second.nextBefore, null);
    assert.equal(second.items.length, 1);
    assert.ok(!ids.includes(second.items[0].id));
    const result = await request("/notifications/read", token, { ids }, "PATCH");
    assert.equal(result.unread, 2);
    assert.equal((await request("/notifications", token)).items[0].read, false);
  });

  await t.test("three recent customers flag a listing for admins without hiding it", async () => {
    const third = await login("9000000005", "consumer");
    const other = await login("9000000006", "worker");
    const report = { reportedWorkerId: id, reason: "no_show" };
    const dashboard = (): Promise<AdminData> => request("/admin/dashboard", a);
    await request(manage + "/verify", a, { status: "verified" }, "PATCH");
    await request("/reports", w, report, "POST", 403);

    // A separate listing has an older open report. Priority should change at the threshold.
    await request("/workers/register", other.accessToken, {
      skillCategory: "Painter",
      city: "Pune",
      yearsExperience: 2
    });
    await db.query(
      "INSERT INTO reports (reported_worker_id, reporter_id, reason) VALUES ($1, $2, 'other')",
      [other.user.id, consumer.user.id]
    );
    const first = await request("/reports", c, report);
    await request("/reports", c, report, "POST", 409);
    await request("/reports", stranger.accessToken, report);
    const below = await dashboard();
    assert.equal(below.stats.flagged, 0);
    assert.equal(below.reports[0]?.workerId, other.user.id);
    assert.ok(below.workers.every((worker) => worker.reviewFlagCount === null));

    const last = await request("/reports", third.accessToken, report);
    const flagged = await dashboard();
    assert.equal(flagged.stats.flagged, 1);
    assert.equal(flagged.workers[0]?.id, id);
    assert.equal(flagged.workers[0]?.reviewFlagCount, 3);
    assert.equal(flagged.workers[0]?.suspended, false);
    assert.equal(flagged.reports[0]?.workerId, id);
    assert.equal(flagged.reports[0]?.reviewFlagCount, 3);
    assert.equal(flagged.reports.at(-1)?.reviewFlagCount, null);
    assert.equal((await request(profile)).profile.reviewFlagCount, undefined);
    const search = await request("/search/workers?city=Pune&skill=Carpenter");
    assert.equal(search.workers[0].id, id);
    assert.equal(search.workers[0].reviewFlagCount, undefined);

    await db.query("UPDATE reports SET created_at=NOW()-INTERVAL '31 days' WHERE id=$1", [
      first.id
    ]);
    const aged = await dashboard();
    assert.equal(aged.stats.flagged, 0);
    assert.equal(aged.stats.reports, 4);
    await db.query(
      "UPDATE reports SET status='under_review', created_at=NOW()-INTERVAL '29 days' WHERE id=$1",
      [first.id]
    );
    assert.equal((await dashboard()).stats.flagged, 1);
    await request("/admin/reports/" + last.id, a, { status: "dismissed" }, "PATCH");
    assert.equal((await dashboard()).stats.flagged, 0);
    assert.equal(
      (await request("/notifications", third.accessToken)).items[0].kind,
      "report_dismissed"
    );
    await request(profile);
  });

  await t.test("refresh rotates and logout invalidates the session", async () => {
    const refresh = await request("/auth/refresh", "", {}, "POST", 200, consumer.cookie);
    await request("/auth/refresh", "", {}, "POST", 401, consumer.cookie);
    await request("/auth/logout", "", {}, "POST", 200, refresh.cookie);
    await request("/auth/refresh", "", {}, "POST", 401, refresh.cookie);
  });
});
