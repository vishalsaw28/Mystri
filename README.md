# Mystri

Mystri helps people find skilled workers around Bengaluru, compare rates and contact them directly by phone or WhatsApp. Workers keep their full pay. The two parties agree on the job and price themselves.

**Status** · Phase 1 web app with Phase 2 features in progress. Live SMS, cloud media, hosting and operational checks still need staging verification. This branch replaces the older MongoDB implementation with a TypeScript workspace backed by PostgreSQL. It does not import MongoDB accounts, images or passwords. See the [release checklist](docs/release.md) before switching a live environment.

## Run it locally

Install Node.js 22.13+ with npm 10 and start Docker Desktop with Linux containers. Use the repository root for every command. The examples use PowerShell.

```powershell
git clone https://github.com/vishalsaw28/Mystri.git
cd Mystri
# While the pull request is open
git switch feature/mystri-postgres

npm ci
Copy-Item .env.example .env
npm run db:up
npm run db:migrate
npm run db:seed
npm run dev
```

Already in a configured checkout? Keep your existing `.env`. After restarting Docker, run `npm run db:up` and `npm run dev`. To pick up new migrations, run `npm run db:migrate` again. On macOS or Linux use `cp .env.example .env` when creating the file.

- Open [Mystri](http://localhost:5173). Search for **Plumber** in **Bengaluru**. Three sample listings are available after seeding. Their numbers are intentionally invalid and cannot be revealed.
- Open [API readiness](http://localhost:4000/api/v1/health/ready) to check PostgreSQL. The dev server prints the six-digit code in the terminal running `npm run dev`. Local console mode sends no SMS.
- Stop the app with Ctrl+C. Use `npm run db:stop` to stop the containers and retain your local data. The databases listen only on localhost, on ports 5432 and 6379.

## Try a complete job

For a local rehearsal, leave `OTP_DELIVERY_MODE=console` and Cloudinary fields blank. Use three separate test numbers that you control. Sign out between roles or use different browser profiles. Tabs in the same browser profile share a refresh cookie.

1. **Worker** — Choose **I offer a service**, verify your number and save your name and role. Add a trade, city, experience, rates and a portrait. Add up to five work samples. Open your name in the header to revisit the dashboard.
2. **Admin** — Enroll a separate, unused phone number from a second terminal with the commands below. Sign in with it, open the account menu, inspect the listing and click **Approve**. The public badge means the listing was reviewed. It does not assert government identity verification.
3. **Customer** — Search for the trade and city you used. Choose **Contact**, sign in as a customer and confirm a phone or WhatsApp reveal. The worker receives the name and optional job note. In development the API logs a notification event.
4. **Worker** — Open the bell next to your name and choose **A customer requested your contact details**. Read the job note and click **Start job**.
5. **Customer** — Open the job from the bell or **My jobs**, choose **Confirm completion** and submit a rating. Each party may review the completed job once. Customer reviews update the public worker rating. Reviews about customers remain private.
6. **Moderation** — A customer can report a listing. The admin can resolve or dismiss a report and separately suspend or reinstate a listing. Edits to a profile or new photos return it to the approval queue. Changing availability keeps its approval.

```powershell
$env:ADMIN_PHONE = Read-Host "Unused admin mobile number"
npm run admin:create
Remove-Item Env:ADMIN_PHONE
```

The enrollment command creates a new admin record and refuses to promote an existing user. No admin password or default admin number is shipped. Keep database and terminal access restricted.

## How notifications work

After you run `npm run db:migrate`, new contact requests, job changes, shared completion photos, reviews and moderation decisions trigger in-app alerts. There is no backfill for earlier activity. The bell checks the unread count once a minute while the tab is visible and when you return to the tab. Open the inbox and click **Refresh** to check immediately.

Opening one alert marks it as read. **Mark this page as read** only affects the displayed alerts, up to 20 at a time. Older alerts and new arrivals stay unread. The inbox stores event types and references. Names, job notes and phone numbers stay out of notification records. In-app alerts do not require an SMS provider.

## How report flags work

When **three different customers** have unresolved reports about the same worker from the last **30 days**, the admin dashboard puts that listing and its reports first. A flag is private to admins. The worker stays visible and customers can still contact them. An admin must explicitly choose **Suspend** to take a listing down for a complaint.

Each customer can have one open report per listing. The [database view](apps/api/migrations/006_admin_review_flags.sql) counts open and under-review reports each time the dashboard loads. Resolved, dismissed and older reports no longer count toward the flag. Older unresolved reports remain available for review. Use **Refresh** to see the current queue.

## Share a completion photo

After confirming completion, a customer can share one optional photo from **My jobs**. Choose **Add completion photo**, select a JPEG, PNG or WebP up to 5 MB and 25 megapixels and check the local preview. Nothing uploads until you choose **Share photo**. Avoid faces, documents and addresses. The customer can replace or remove the photo later.

The worker can open **Your customer shared a completion photo** from the bell or find the job under **My jobs**. Choose **View completion photo** to download and display the image. Opening the alert alone shows only the job details. Replacing the photo keeps the same alert and its read status. Use **Refresh** to reload an open photo after a replacement or a failed download.

Only the two job participants can fetch the image through Mystri. The API strips image metadata, converts the image to WebP and keeps it in PostgreSQL without a public URL. Removing a photo clears its alert and stops future downloads. Anyone who already saw it could have saved a copy.

## How the code fits together

| Start here | What it does |
| --- | --- |
| [App.tsx](apps/web/src/App.tsx) | Chooses which screen or account dialog to display |
| [Directory.tsx](apps/web/src/Directory.tsx) | Sends search filters and renders the results |
| [Notifications.tsx](apps/web/src/Notifications.tsx) | Shows the bell, loads a page of alerts and links a job alert to the matching job |
| [JobPhoto.tsx](apps/web/src/JobPhoto.tsx) | Previews a local file before upload and fetches a shared photo only when opened |
| [Admin.tsx](apps/web/src/Admin.tsx) | Displays flagged listings and keeps decisions about reports and suspensions separate |
| [api.ts](apps/web/src/api.ts) | Sends requests, keeps access tokens in memory and coordinates refresh |
| [API router](apps/api/src/routes/index.ts) | Connects each URL to its handler |
| [Contact service](apps/api/src/services/contact.service.ts) | Checks the customer, locks the daily counter, creates the contact and queues a notification |
| [Job service](apps/api/src/services/job.service.ts) | Enforces who can start, complete and review a job |
| [Job photo service](apps/api/src/services/job-photo.service.ts) | Keeps one optional completion photo private to the customer and worker on a job |
| [Notification service](apps/api/src/services/notification.service.ts) | Saves job and moderation events with their originating changes and limits inbox reads to the signed-in user |
| [Migrations](apps/api/migrations) | Defines tables, indexes and constraints in numbered SQL files |
| [Shared types](packages/shared-types/src/index.ts) | Describes the data exchanged by React and Express |

**A useful first exercise** — Follow a search from `Directory.tsx` through `search.routes.ts` and `search.controller.ts` into `search.service.ts`. Change the locality and watch which profiles match. The database query only selects fields the directory needs. The phone number is fetched separately when a customer confirms contact.

## Quality checks

| Command | Purpose |
| --- | --- |
| `npm run lint` | ESLint across both apps and the shared package |
| `npm run typecheck` | Strict TypeScript checks |
| `npm test` | Phone normalization and image validation |
| `npm run test:integration` | Real HTTP, PostgreSQL/PostGIS and Redis with an isolated temporary schema |
| `npm run build` | Compile the API, shared types and web app, including the offline shell |
| `npx playwright install --only-shell chromium` | Install the browser for web tests once |
| `npm run test:web` | Run the built app at desktop and mobile sizes using simulated API replies |
| `npm run format` | Format source and tests with Prettier |

Run the databases before integration tests. The suite defaults to the local Compose database and uses a unique schema which it removes on completion. It ignores live SMS and media credentials. Run the build before the browser tests. [GitHub Actions](.github/workflows/ci.yml) runs these checks on pull requests and pushes to main.

## Local troubleshooting

- **No code on your phone** — In console mode look in the API terminal. Only the latest code works. It lasts ten minutes and allows five attempts. Send limits are three per number and twenty per IP per ten minutes.
- **Missing listing** — Confirm the portrait and approval, check the search filters and use the correct trade spelling. A pending or suspended listing stays out of the directory.
- **Connection refused** — Check Docker Desktop and `docker compose -f infra/docker/docker-compose.yml ps`. Make sure no other app owns the database ports. Restart the app after editing `.env`.
- **No offline support in dev** — The service worker runs in a production build. It caches the static shell. Searches, authentication and contact reveals still need the network.

## API and roadmap

See the [HTTP reference](docs/api.md) and [release checklist](docs/release.md). The current UI is in English. Future work includes Hindi, abuse monitoring, push notifications, saved workers, chat, payments and mobile apps. Mystri currently collects no identity documents and handles no payments.
