# Mystri HTTP reference

All routes use `/api/v1`. Successful JSON responses contain `success`, `message` and `data`. Errors contain a message and may include field issues. Use JSON bodies except for photos. Send the short-lived token as `Authorization: Bearer <accessToken>` on protected calls. Browser requests include cookies.

| Method | Path | Access and input |
| --- | --- | --- |
| GET | `/health`, `/health/ready` | Public process and database checks |
| POST | `/auth/send-otp` | Indian mobile `phone` |
| POST | `/auth/verify-otp` | `phone` and six-digit string `code` |
| POST | `/auth/refresh`, `/auth/logout` | Rotates or revokes the HTTP-only refresh cookie |
| GET | `/auth/me` | Current user |
| GET | `/notifications` | Signed-in user's newest 20 events. Pass the returned `nextBefore` as `?before=...` for older items. A null cursor means the last page |
| GET | `/notifications/unread` | Unread count for this account |
| PATCH | `/notifications/read` | Send `{"ids":["42","41"]}` with 1–20 string IDs. Only this user's matching items change. Returns the remaining unread count |
| POST | `/auth/profile` | One-time `name` and `role` of worker or consumer |
| GET | `/search/workers` | Public filters below |
| GET | `/search/skills`, `/search/cities?q=Ben` | Public suggestions |
| POST | `/workers/register` | Worker creates or replaces their listing. Required fields are `skillCategory`, `city` and integer `yearsExperience` |
| GET | `/workers/me`, `/workers/:id` | Own listing including pending, or approved public listing |
| PATCH | `/workers/:id` | Owner changes selected profile fields |
| PATCH | `/workers/:id/availability` | Owner sets `availabilityStatus` to available, tomorrow or unavailable |
| POST | `/workers/:id/photos?kind=portrait` or `?kind=work` | Owner uploads one raw JPEG, PNG or WebP body with the matching Content-Type. Limit 5 MB and 25 megapixels |
| DELETE | `/workers/:id/photos` | Owner supplies the work photo `url` from their listing |
| POST | `/contacts` | Customer supplies `workerId`, `contactMethod` of phone or whatsapp, and optional `jobDescription`. Up to ten per customer per India calendar day |
| GET | `/contacts?page=1`, `/contacts/:id` | Participants only. Jobs include `hasPhoto`. The history omits image data and phone numbers |
| PATCH | `/contacts/:id/status` | Worker sets `in_progress`. Customer sets `completed` after that. Either can set `cancelled` on an open job |
| PUT | `/contacts/:id/photo` | Customer on a completed job uploads or replaces one photo. Raw JPEG, PNG or WebP up to 5 MB and 25 megapixels. Set the corresponding Content-Type |
| GET | `/contacts/:id/photo` | Customer or worker on this job. Returns raw `image/webp` and `Cache-Control: no-store`. Requires the bearer token even for an image request |
| DELETE | `/contacts/:id/photo` | The job's customer removes the stored photo |
| POST | `/reviews` | Participant supplies `contactId`, integer `rating` from 1 to 5 and optional `reviewText` up to 500 characters |
| GET | `/reviews/:id?page=1` | Public reviews by worker ID |
| PATCH | `/reviews/:id/hide` | Admin supplies boolean `hidden`. Rating is recalculated |
| POST | `/reports` | Customer supplies `reportedWorkerId`, `reason` and optional `description` |
| GET | `/admin/dashboard?page=1` | Admin counts, listings and open reports. Up to 20 of each per page, flagged listings and their reports first |
| PATCH | `/admin/workers/:id/verify` | Admin sets `status` to verified or unverified |
| PATCH | `/admin/workers/:id/suspend` | Admin supplies boolean `suspended` |
| PATCH | `/admin/reports/:id` | Admin sets `status` to resolved or dismissed |

## Example search

```powershell
$base = "http://localhost:4000/api/v1"
$result = Invoke-RestMethod "$base/search/workers?skill=Plumber&city=Bengaluru&availableOnly=true"
$result.data.workers | Select-Object name, locality, dailyRateInr
```

Skill and city use case-insensitive exact matching. Locality is a substring. Optional filters include `locality`, `minRating`, `availableOnly`, `page` and `limit` (1–50). The API accepts latitude and longitude as a pair for both profiles and searches. PostGIS computes distance in metres where both locations exist. The web form currently uses city and neighbourhood.

The API accepts one open report per customer and listing. Reasons are `fake_profile`, `no_show`, `overcharge`, `abusive`, `spam` and `other`. For executable request examples see the [integration suite](../apps/api/tests/integration.test.ts).

## Admin review flags

`stats.flagged` counts distinct listings with at least three different customers reporting them in the last 30 days. Only `open` and `under_review` reports qualify. A dashboard listing and each of its open reports include `reviewFlagCount` (the number of qualifying customers, or `null` below three) and `suspended` (boolean). The dashboard recalculates flags on each request. Public profiles and search results omit moderation data.

Resolving or dismissing a report removes it from the count. A flag never changes the listing's visibility. Suspension and reinstatement require a separate admin request.

## Private completion photos

The API resizes each photo to fit within 1000 × 1000 pixels, removes metadata and stores up to 1 MiB of WebP data in PostgreSQL. A failed replacement preserves the existing image. Requests from unrelated accounts, including admins, return 404. No public media URL is issued. The app can show a photo only after an authenticated fetch. Deleting it prevents new downloads. It cannot remove copies already saved by the other participant.

With [migration 008](../apps/api/migrations/008_job_photo_notifications.sql), a successful `PUT` creates a `job_photo_shared` inbox item for the worker if one does not already exist. It contains the job's `contactId` and standard inbox fields. The photo and alert are saved in one transaction. Retries and replacements preserve the alert ID, timestamp and read status. A successful `DELETE` removes both the photo and the alert. Sharing again creates a new unread alert. The migration sends no alerts for existing photos.
