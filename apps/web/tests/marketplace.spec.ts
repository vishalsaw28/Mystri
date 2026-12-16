import { test, expect } from "@playwright/test";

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
