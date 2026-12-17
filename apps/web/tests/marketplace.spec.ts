import { test, expect } from "@playwright/test";
import sharp from "sharp";

const worker = {
  id: "sample",
  name: "Aarav Rao",
  city: "Bengaluru",
  locality: "Koramangala",
  skillCategory: "Plumber",
  yearsExperience: 8,
  dailyRateInr: 800,
  skillTags: ["Pipe fitting"],
  availabilityStatus: "available",
  totalReviews: 0,
  ratingAvg: 0,
  verificationStatus: "verified",
  workPhotoUrls: [],
  isDemo: false
};

// These fixtures never request a live OTP or call an external provider.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace("/api/v1/", "");
    const match = !url.searchParams.get("skill") || url.searchParams.get("skill") === "Plumber";
    const replies: Record<string, unknown> = {
      "search/workers": {
        workers: match ? [worker] : [],
        pagination: { total: match ? 1 : 0, pageCount: 1 }
      },
      "reviews/sample": { reviews: [] },
      "notifications/unread": { unread: 0 },
      notifications: { items: [], nextBefore: null },
      "auth/send-otp": { phone: "+91******12", deliveryMode: "console" },
      "auth/verify-otp": {
        user: { id: "test", name: "Customer", role: "consumer", profileCompleted: true },
        accessToken: "test"
      },
      contacts: { contact: { workerPhone: "+910000000001", contactMethod: "whatsapp" } }
    };
    const data = replies[path];
    await route.fulfill({ status: data ? 200 : 401, json: { success: Boolean(data), data } });
  });
});

test("search, profile and OTP-gated WhatsApp contact", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "View profile" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("home.png") });
  await page.getByRole("link", { name: "Find a worker" }).last().click();
  await page.getByRole("button", { name: "Electrician" }).click();
  await expect(page.getByText("No matching workers")).toBeVisible();
  await page.getByRole("button", { name: "Plumber", exact: true }).click();
  await page.getByLabel("Neighbourhood").fill("Koramangala");
  await page.getByRole("button", { name: "Find workers" }).click();
  await expect(page).toHaveURL(/locality=Koramangala/);
  await page.getByRole("button", { name: "View profile" }).click();
  await expect(page.getByRole("dialog")).toContainText("Pipe fitting");
  await page.getByRole("button", { name: "Contact Aarav" }).click();
  await page.getByLabel("Mobile number").fill("9000000012");
  await page.getByRole("button", { name: "Send one-time code" }).click();
  await expect(page.getByText(/API terminal/)).toBeVisible();
  await page.getByLabel("One-time code").fill("123456");
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await page.getByRole("button", { name: "WhatsApp" }).click();
  await expect(page.getByText("+910000000001")).toHaveCount(0);
  await page.getByRole("button", { name: "Reveal number" }).click();
  await expect(page.getByRole("link", { name: "Open WhatsApp" })).toHaveAttribute(
    "href",
    "https://wa.me/910000000001"
  );
  await expect(page.getByRole("dialog")).toBeInViewport({ ratio: 0.99 });
});

test("built shell can reopen offline", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: /Skilled hands/ })).toBeVisible();
});

test("inbox opens the right job and marks only the displayed alerts", async ({ page }, info) => {
  const createdAt = "2026-04-02T08:15:00Z";
  const items = [
    { id: "3", kind: "contact_received", contactId: "job-a", createdAt, read: false },
    { id: "2", kind: "listing_approved", contactId: null, createdAt, read: false },
    { id: "1", kind: "review_received", contactId: "job-b", createdAt, read: false }
  ];
  const writes: string[][] = [];
  const unread = () => items.filter((item) => !item.read).length;
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    switch (url.pathname.split("/v1/")[1]) {
      case "auth/refresh":
        return ok({
          user: { id: "worker-id", name: "Aarav", role: "worker", profileCompleted: true },
          accessToken: "test"
        });
      case "notifications/unread":
        return ok({ unread: unread() });
      case "notifications":
        return url.searchParams.get("before") === "2"
          ? ok({ items: items.slice(2), nextBefore: null })
          : ok({ items: items.slice(0, 2), nextBefore: "2" });
      case "notifications/read": {
        const { ids } = request.postDataJSON();
        expect(request.method()).toBe("PATCH");
        writes.push(ids);
        for (const item of items) if (ids.includes(item.id)) item.read = true;
        return ok({ unread: unread() });
      }
      case "contacts/job-a":
        return ok({
          job: {
            id: "job-a",
            contactedAt: createdAt,
            consumerName: "Meera",
            description: "Repair a tap",
            status: "initiated"
          }
        });
      default:
        return route.fallback();
    }
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Notifications, 3 unread" }).click();
  const panel = page.getByRole("dialog");
  const contact = panel.getByRole("button", { name: /customer requested/ });
  await expect(contact).toBeVisible();
  await expect(panel).toBeInViewport({ ratio: 0.99 });
  await page.screenshot({ path: info.outputPath("inbox.png"), animations: "disabled" });
  await contact.click();
  await expect(panel).toContainText("Repair a tap");
  await expect(panel.getByRole("button", { name: "Start job" })).toBeVisible();
  await panel.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Notifications, 2 unread" }).click();
  await panel.getByRole("button", { name: "Mark this page as read" }).click();
  await expect(panel.getByText("Unread")).toHaveCount(0);
  await panel.getByRole("button", { name: "Older" }).click();
  await expect(panel.getByText("You received a review")).toBeVisible();
  await expect(panel.getByText("Unread")).toHaveCount(1);
  await panel.getByRole("button", { name: "Newest" }).click();
  await expect(contact).toBeVisible();
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "Notifications, 1 unread" })).toBeVisible();
  expect(writes).toEqual([["3"], ["2"]]);
});

test("inbox retries when offline without signing the user out", async ({ page }) => {
  await page.route("**/api/v1/auth/refresh", (route) =>
    route.fulfill({
      json: {
        success: true,
        data: {
          user: { id: "customer-id", name: "Meera", role: "consumer", profileCompleted: true },
          accessToken: "test"
        }
      }
    })
  );
  await page.route("**/api/v1/notifications", (route) => route.abort(), { times: 1 });
  await page.goto("/");
  await page.getByRole("button", { name: /Notifications/ }).click();
  await expect(page.getByRole("alert")).toContainText("Could not load");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("No notifications yet.")).toBeVisible();
});

test("an admin can dismiss a flagged report without suspending the listing", async ({
  page
}, info) => {
  const reports = ["Karan", "Deepa", "Simran"].map((reporter, index) => ({
    id: String(index),
    workerId: worker.id,
    workerName: worker.name,
    reporter,
    createdAt: "2026-04-02T08:15:00Z",
    reason: "no_show",
    suspended: false
  }));
  const writes: string[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split("/v1/")[1];
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    if (path === "auth/refresh") {
      return ok({
        user: { id: "admin", name: "Operator", role: "admin", profileCompleted: true },
        accessToken: "test"
      });
    }
    if (path === "admin/dashboard") {
      const reviewFlagCount = reports.length >= 3 ? reports.length : null;
      return ok({
        stats: {
          workers: 1,
          pending: 0,
          consumers: 3,
          contacts: 3,
          reports: reports.length,
          flagged: reviewFlagCount ? 1 : 0
        },
        reports: reports.map((report) => ({ ...report, reviewFlagCount })),
        workers: [{ ...worker, suspended: false, reviewFlagCount }]
      });
    }
    if (request.method() === "PATCH" && path?.startsWith("admin/")) {
      writes.push(path);
      if (path === "admin/reports/0" && request.postDataJSON().status === "dismissed")
        reports.shift();
      return ok({});
    }
    return route.fallback();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Operator" }).click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByText("1 listing flagged.")).toBeVisible();
  await expect(panel.getByText(/Flagged for review · 3 customers/)).toHaveCount(4);
  await page.screenshot({ path: info.outputPath("flag.png"), animations: "disabled" });
  await panel.getByRole("button", { name: "Dismiss" }).first().click();
  await expect(panel.getByText("Open reports (2)")).toBeVisible();
  await expect(panel.getByText(/Flagged for review/)).toHaveCount(0);
  await expect(panel.getByText("Aarav Rao · verified")).toBeVisible();
  expect(writes).toEqual(["admin/reports/0"]);
});

test("new workers can complete setup, set a rate and change availability", async ({ page }) => {
  let listing: Record<string, unknown> | null = null;
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split("/v1/")[1];
    const user = { id: "worker-id", phone: "+910000000001" };
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    switch (path) {
      case "auth/verify-otp":
        return ok({ user: { ...user, profileCompleted: false }, accessToken: "test" });
      case "auth/profile":
        return ok({
          user: { ...user, ...request.postDataJSON(), profileCompleted: true },
          accessToken: "test"
        });
      case "workers/register":
        listing = { ...request.postDataJSON(), workPhotoUrls: [], verificationStatus: "submitted" };
        return ok({ profile: listing });
      case "workers/me":
        return listing
          ? ok({ profile: listing })
          : route.fulfill({ status: 404, json: { success: false } });
      case "workers/worker-id/availability":
        listing = { ...listing, ...request.postDataJSON() };
        return ok({ profile: listing });
      case "contacts":
        return ok({ jobs: [] });
      default:
        return route.fallback();
    }
  });
  await page.goto("/");
  await page.getByRole("button", { name: "I offer a service" }).click();
  await page.getByLabel("Mobile number").fill("9000000012");
  await page.getByRole("button", { name: "Send one-time code" }).click();
  await page.getByLabel("One-time code").fill("123456");
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await page.getByLabel("Your name").fill("Demo Worker");
  await page.getByRole("button", { name: "Save profile" }).click();
  const panel = page.getByRole("dialog");
  await panel.getByLabel("Trade", { exact: true }).fill("Painter");
  await panel.getByLabel("Years in trade").fill("7");
  await panel.getByLabel("City").fill("Pune");
  await panel.getByLabel("per day").fill("800");
  await panel.getByRole("button", { name: "Save listing" }).click();
  await expect(panel).toContainText("Painter");
  await panel.getByLabel("Availability").selectOption("tomorrow");
  await expect.poll(() => listing?.availabilityStatus).toBe("tomorrow");
  expect(listing).toMatchObject({ dailyRateInr: 800, yearsExperience: 7, city: "Pune" });
});

const completedJob = {
  id: "done",
  status: "completed",
  workerId: worker.id,
  workerName: worker.name,
  consumerName: "Deepa",
  reviewed: true,
  description: "Repair the tap",
  contactedAt: "2026-03-20T08:15:00Z"
};

function photoFixture(width = 160) {
  return sharp({
    create: { width, height: 90, channels: 3, background: "#245849" }
  })
    .webp()
    .toBuffer();
}

test("a photo alert opens the job without downloading the private image", async ({ page }) => {
  const alert = {
    id: "21",
    kind: "job_photo_shared",
    contactId: completedJob.id,
    createdAt: "2026-04-02T08:15:00Z",
    read: false
  };
  let downloads = 0;
  let hasPhoto = true;
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    switch (new URL(request.url()).pathname.split("/v1/")[1]) {
      case "auth/refresh":
        return ok({
          user: { id: worker.id, name: "Aarav", role: "worker", profileCompleted: true },
          accessToken: "worker"
        });
      case "notifications/unread":
        return ok({ unread: alert.read ? 0 : 1 });
      case "notifications":
        return ok({ items: [alert], nextBefore: null });
      case "notifications/read":
        expect(request.postDataJSON()).toEqual({ ids: [alert.id] });
        alert.read = true;
        return ok({ unread: 0 });
      case "contacts/done":
        return ok({ job: { ...completedJob, hasPhoto } });
      case "contacts/done/photo":
        downloads++;
        expect(request.headers().authorization).toBe("Bearer worker");
        return route.fulfill({ body: await photoFixture(), contentType: "image/webp" });
      default:
        return route.fallback();
    }
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Notifications, 1 unread" }).click();
  const panel = page.getByRole("dialog");
  await panel.getByRole("button", { name: /shared a completion photo/ }).click();
  await expect(panel).toContainText(completedJob.description);
  expect(alert.read).toBe(true);
  const view = panel.getByRole("button", { name: "View completion photo" });
  await expect(view).toBeVisible();
  expect(downloads).toBe(0);
  await view.click();
  await expect(panel.getByAltText("Completed work")).toBeVisible();
  expect(downloads).toBe(1);

  hasPhoto = false;
  await panel.getByRole("button", { name: "Refresh" }).click();
  await expect(panel).toContainText("This photo is no longer shared.");
  await expect(view).toHaveCount(0);
  await expect(panel.getByAltText("Completed work")).toHaveCount(0);
  expect(downloads).toBe(1);
});

test("completion photos need a preview and an explicit share, workers can only view", async ({
  page
}, info) => {
  const image = await photoFixture();
  const upload = { name: "fixture.webp", mimeType: "image/webp", buffer: image };
  const calls: string[] = [];
  let role = "consumer";
  let workerSessions = 0;
  let stored = false;
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split("/v1/")[1];
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    switch (path) {
      case "auth/refresh":
        return ok({
          user: {
            id: role,
            name: role === "consumer" ? "Deepa" : "Aarav",
            role,
            profileCompleted: true
          },
          accessToken: role === "worker" && ++workerSessions === 1 ? "expired" : role
        });
      case "workers/me":
        return ok({ profile: worker });
      case "contacts":
        return ok({ jobs: [{ ...completedJob, hasPhoto: stored }] });
      case "contacts/done/photo":
        if (request.headers().authorization === "Bearer expired") {
          return route.fulfill({ status: 401, json: { success: false } });
        }
        expect(request.headers().authorization).toBe("Bearer " + role);
        calls.push(request.method());
        if (request.method() === "GET") {
          expect(stored).toBe(true);
          return route.fulfill({ body: image, contentType: "image/webp" });
        }
        expect(role).toBe("consumer");
        if (request.method() === "PUT") {
          expect(request.postDataBuffer()).toEqual(image);
          stored = true;
        } else {
          expect(request.method()).toBe("DELETE");
          stored = false;
        }
        return ok({ hasPhoto: stored });
      default:
        return route.fallback();
    }
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Deepa" }).click();
  const panel = page.getByRole("dialog");
  await panel.getByRole("button", { name: /Add completion photo/ }).click();
  await panel.getByLabel("Choose photo").setInputFiles({
    ...upload,
    buffer: Buffer.alloc(5 * 1024 * 1024 + 1)
  });
  await expect(panel.getByRole("alert")).toContainText("up to 5 MB");
  await panel.getByRole("button", { name: "Close photo panel" }).click();
  await panel.getByRole("button", { name: /Add completion photo/ }).click();
  await expect(panel.getByRole("alert")).toHaveCount(0);
  // A highly compressible photo can exceed the pixel limit without exceeding 5 MB.
  const large = await sharp({
    create: { width: 5001, height: 5000, channels: 3, background: "green" }
  })
    .png()
    .toBuffer();
  await panel.getByLabel("Choose photo").setInputFiles({
    name: "large.png",
    mimeType: "image/png",
    buffer: large
  });
  await expect(panel.getByRole("alert")).toContainText("up to 25 megapixels");
  await expect(panel.getByRole("button", { name: "Share photo" })).toBeDisabled();
  await panel.getByRole("button", { name: "Cancel" }).click();
  await panel
    .getByLabel("Choose photo")
    .setInputFiles({ ...upload, buffer: Buffer.from("broken") });
  await expect(panel.getByRole("alert")).toContainText("Choose a valid image");
  await expect(panel.getByRole("button", { name: "Share photo" })).toBeDisabled();
  await panel.getByRole("button", { name: "Cancel" }).click();
  await panel.getByLabel("Choose photo").setInputFiles(upload);
  await expect(panel.getByAltText("Preview before sharing")).toBeVisible();
  expect(calls).toEqual([]);
  await page.route(
    "**/contacts/done/photo",
    (route) =>
      route.fulfill({ status: 413, json: { success: false, message: "Choose a smaller image." } }),
    { times: 1 }
  );
  await panel.getByRole("button", { name: "Share photo" }).click();
  await expect(panel.getByRole("alert")).toContainText("Choose a smaller image");
  await panel.getByRole("button", { name: "Cancel" }).click();
  await expect(panel.getByRole("alert")).toHaveCount(0);
  await panel.getByLabel("Choose photo").setInputFiles(upload);
  await panel.getByRole("button", { name: "Share photo" }).click();
  await expect(panel.getByAltText("Completed work")).toBeVisible();
  await expect(panel.getByText("Photo shared with your worker.")).toBeVisible();
  await panel.getByLabel("Choose replacement").setInputFiles(upload);
  await panel.getByRole("button", { name: "Replace photo" }).click();
  await expect(panel.getByAltText("Completed work")).toBeVisible();
  expect(calls).toEqual(["PUT", "GET", "PUT", "GET"]);

  role = "worker";
  await page.reload();
  await page.getByRole("button", { name: "Aarav", exact: true }).click();
  await panel.getByRole("button", { name: "View completion photo" }).click();
  await expect(panel.getByAltText("Completed work")).toBeVisible();
  await expect(panel.getByLabel("Choose replacement")).toHaveCount(0);
  expect(workerSessions).toBe(2);
  await expect(panel.getByRole("button", { name: "Remove photo" })).toHaveCount(0);

  role = "consumer";
  await page.reload();
  await page.getByRole("button", { name: "Deepa" }).click();
  await panel.getByRole("button", { name: "View completion photo" }).click();
  await expect(panel.getByAltText("Completed work")).toBeVisible();
  await panel.getByRole("button", { name: "Remove photo" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("completion.png"), animations: "disabled" });
  await panel.getByRole("button", { name: "Remove photo" }).click();
  expect(stored).toBe(true);
  await panel.getByRole("button", { name: "Confirm removal" }).click();
  await expect(panel.getByText("Photo removed.")).toBeVisible();
  await expect(panel.getByAltText("Completed work")).toHaveCount(0);
  expect(calls).toEqual(["PUT", "GET", "PUT", "GET", "GET", "GET", "DELETE"]);
});

test("refreshing jobs retries an open photo and reflects replacements and removal", async ({
  page
}) => {
  let hasPhoto = true;
  let downloads = 0;
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.split("/v1/")[1];
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    switch (path) {
      case "auth/refresh":
        return ok({
          user: { id: worker.id, name: "Aarav", role: "worker", profileCompleted: true },
          accessToken: "worker"
        });
      case "workers/me":
        return ok({ profile: worker });
      case "contacts":
        return ok({ jobs: [{ ...completedJob, hasPhoto }] });
      case "contacts/done/photo":
        downloads++;
        if (downloads === 1) return route.abort();
        return route.fulfill({
          body: await photoFixture(downloads === 2 ? 160 : 120),
          contentType: "image/webp"
        });
      default:
        return route.fallback();
    }
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Aarav", exact: true }).click();
  const panel = page.getByRole("dialog");
  const view = panel.getByRole("button", { name: "View completion photo" });
  const refresh = panel.getByRole("button", { name: "Refresh", exact: true });
  const photo = panel.getByAltText("Completed work");
  await expect(view).toBeVisible();
  expect(downloads).toBe(0);
  await view.click();
  await expect(panel.getByRole("alert")).toContainText("Photo unavailable");
  await refresh.click();
  await expect(photo).toHaveJSProperty("naturalWidth", 160);
  await refresh.click();
  await expect(photo).toHaveJSProperty("naturalWidth", 120);
  hasPhoto = false;
  await refresh.click();
  await expect(photo).toHaveCount(0);
  await expect(view).toHaveCount(0);
  expect(downloads).toBe(3);
});
