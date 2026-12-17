# Before a public pilot

The app runs locally with Docker, simulated SMS and local files. No deployment or live vendor calls are part of the development setup.

## Data and hosting

1. Provision a dedicated PostgreSQL database with PostGIS and pgcrypto, and a private Redis instance. Configure TLS, restricted credentials and backups. Verify a restore on a separate database.
2. Review and back up any existing installation. This branch replaces the previous client and server directories and their deployment configuration. It uses a new database. A live MongoDB installation needs a separate data mapping, consent review and migration rehearsal before cutover. Retain the previous build, database and deployment settings for rollback.
3. Set the variables below in a secret manager or hosting dashboard. Keep secrets out of Git and frontend build variables. Never use development credentials on a public host.
4. In a clean checkout run `npm ci`, the checks in the README and `npm run build`. Run `npm run db:migrate` once using a release job with migration privileges. Leave the demo seed off hosted systems.
5. Run `npm run start -w @mystri/api` with `API_PORT` set to the host port. Serve `apps/web/dist` over HTTPS. Prefer a single site with a reverse proxy forwarding `/api/v1` to Express. Serve `sw.js` with revalidation. Keep the refresh cookie on the same site.
6. Check `/api/v1/health/ready`, Redis availability, login, photo uploads and notification delivery. Enroll a dedicated operator number with the admin command and verify that a customer cannot access the dashboard.

## Settings

| Variable | Use |
| --- | --- |
| `NODE_ENV` | Use `production` for the hosted API. Console OTP and local image storage are development features |
| `POSTGRES_URL`, `REDIS_URL` | Private service connections |
| `JWT_ACCESS_SECRET` | A fresh, randomly generated secret of at least 32 characters per environment |
| `JWT_ACCESS_TTL_SECONDS` | Defaults to 900. Logout revokes refresh. Already issued access tokens can last through their remaining lifetime |
| `WEB_BASE_URL` | Exact HTTPS frontend origin without a trailing slash |
| `API_BASE_URL` | Origin used for development media URLs |
| `VITE_API_BASE_URL` | Public API origin at web build time. Leave empty for same-origin proxying |
| `OTP_DELIVERY_MODE` | Set `msg91` for live service |
| `MSG91_AUTH_KEY`, `MSG91_SMS_TEMPLATE_ID`, `MSG91_CONTACT_TEMPLATE_ID` | Configure two approved Flow templates. The login template accepts the code in `VAR1` and the contact template accepts the customer's name in `VAR1` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Private server configuration for image storage. Use a dedicated staging account for verification |

## Checks that still require an operator

- Verify the two SMS templates with consented test numbers. Notifications are inserted with the contact, then processed by a PostgreSQL-backed queue in the API process. Failures retry after one, two and four minutes. Monitor unsent rows with four attempts. A crash after vendor acceptance can result in duplicate delivery.
- Verify WebP uploads, replacement, deletion and CDN invalidation in Cloudinary. Profile portraits and work samples are public by link. Do not accept government documents as profile photos.
- Completion photos use PostgreSQL and authenticated requests. Check access as both participants and as an outsider. Keep these routes out of proxy and CDN caches. Budget for up to 1 MiB per photographed job plus backups. Define retention, deletion and backup expiry before collecting real photos.
- Confirm the proxy forwards only trusted client addresses before enabling proxy trust. The API uses the direct peer address by default. Add gateway limits, upload limits and abuse controls. Restrict admin access and review authentication, audit logging and dashboard access before broad rollout.
- Configure error monitoring without logging tokens, codes, phone numbers or request bodies. Test load, provider outages, database restore and rollback. Have privacy terms and support processes reviewed before inviting real users.
- There is no automatic deployment on merge. Decide on hosting, domain, budget and operator ownership separately.
