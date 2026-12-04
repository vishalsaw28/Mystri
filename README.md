# SkillSetu

**Find skilled. Hire direct. Pay fair.**

SkillSetu is a MERN platform where skilled workers (plumbers, electricians, carpenters, ...) create profiles and consumers search, contact, rate and report them directly, with no middleman. Admins verify workers and moderate reports.

- **Live demo:** _coming soon (Vercel)_
- **API:** _coming soon (Render)_

## Test accounts

Created by the seed scripts (development/demo only):

| Role   | Email                    | Password     |
|--------|--------------------------|--------------|
| Admin  | admin@skillsetu.com      | Admin@123    |
| Worker | worker1@skillsetu.com    | Worker@123   |

Register a new account to try the consumer flow.

## Screenshots

| Home | Search |
|------|--------|
| ![Home](docs/screenshots/home.png) | ![Search](docs/screenshots/search.png) |

| Worker profile | Worker dashboard |
|----------------|------------------|
| ![Profile](docs/screenshots/profile.png) | ![Dashboard](docs/screenshots/dashboard.png) |

| Admin panel |
|-------------|
| ![Admin](docs/screenshots/admin.png) |

## Features

- JWT auth with worker / consumer / admin roles (admin cannot self-register)
- Worker profiles: skill, city, locality, experience, daily rate, bio, availability
- Profile and work photo uploads to Cloudinary (JPG/PNG/WebP, 5 MB, max 5 work photos)
- Search by skill, city, locality, minimum rating and availability, with pagination
- Phone number hidden on public profiles; revealed only via an authenticated contact (10 new contacts per consumer per day)
- Reviews tied to a real contact; average rating recalculated automatically
- Reports with automatic suspension after 3 reports in 30 days
- Admin panel: stats, verify/suspend workers, resolve reports
- Security: helmet, CORS, rate limiting, escaped regex search, whitelisted update fields

## Tech stack

| Layer    | Tech |
|----------|------|
| Frontend | React 19, Vite, React Router, Axios, Tailwind CSS 4 |
| Backend  | Node.js, Express 5, Mongoose, JWT, bcryptjs, Multer |
| Database | MongoDB (Atlas in production) |
| Storage  | Cloudinary |
| Hosting  | Vercel (client), Render (server) |

## Project structure

```
client/   React app (Vite)
server/   Express API
  config/ controllers/ middleware/ models/ routes/ seed/ postman/
docs/     screenshots
render.yaml  Render blueprint for the API
```

## Local setup

Requires Node.js 20+ and MongoDB (local or Atlas).

```bash
# API
cd server
cp .env.example .env      # fill in MONGO_URI, JWT_SECRET, Cloudinary keys
npm install
npm run seed:admin        # admin@skillsetu.com / Admin@123
npm run seed:workers      # 8 sample workers
npm run dev               # http://localhost:5000

# Client (new terminal)
cd client
cp .env.example .env      # VITE_API_URL=http://localhost:5000/api
npm install
npm run dev               # http://localhost:5173
```

A Postman collection covering the full API flow is in `server/postman/SkillSetu.postman_collection.json`.

## API endpoints

All routes are prefixed with `/api`. 🔒 = requires `Authorization: Bearer <token>`.

| Method | Route | Access | Description |
|--------|-------|--------|-------------|
| POST | /auth/register | public | Register worker or consumer |
| POST | /auth/login | public | Login, returns JWT |
| GET | /auth/me | 🔒 any | Current user |
| POST | /workers | 🔒 worker | Create own profile |
| GET | /workers/me | 🔒 worker | Own profile |
| GET | /workers/:id | public | Public profile (no phone) |
| PATCH | /workers/:id | 🔒 worker (owner) | Update profile |
| PATCH | /workers/:id/availability | 🔒 worker (owner) | Set availability |
| POST | /workers/:id/photos | 🔒 worker (owner) | Upload work photos (`photos`) |
| POST | /workers/:id/profile-photo | 🔒 worker (owner) | Upload profile photo (`photo`) |
| GET | /search | public | Search workers (`skill`, `city`, `locality`, `minRating`, `available=true`, `page`; 20 per page) |
| GET | /search/skills | public | List of skills |
| POST | /contacts | 🔒 consumer | Reveal worker phone |
| GET | /contacts/mine | 🔒 consumer | My contact history |
| GET | /contacts/worker | 🔒 worker | Who contacted me |
| PATCH | /contacts/:id/status | 🔒 participant | Update contact status |
| POST | /reviews | 🔒 consumer | Rate a contacted worker |
| GET | /reviews/:workerId | public | Worker reviews |
| POST | /reports | 🔒 consumer | Report a worker |
| GET | /admin/stats | 🔒 admin | Platform stats |
| GET | /admin/workers/pending | 🔒 admin | Unverified workers |
| PATCH | /admin/workers/:id/verify | 🔒 admin | Verify worker |
| PATCH | /admin/workers/:id/suspend | 🔒 admin | Suspend / unsuspend worker |
| GET | /admin/reports | 🔒 admin | List reports |
| PATCH | /admin/reports/:id | 🔒 admin | Resolve or dismiss report |

## Deployment

- **Database:** create a MongoDB Atlas cluster and copy the connection string.
- **API (Render):** connect the repo; `render.yaml` sets root `server`, `npm install`, `npm start`. Set `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL` and Cloudinary env vars.
- **Client (Vercel):** import the repo with root directory `client`, set `VITE_API_URL=https://<render-app>.onrender.com/api`. `vercel.json` handles SPA routing.

## What I learned

- Designing role-based REST APIs with JWT and middleware
- Preventing mass assignment, regex injection and phone scraping
- Mongoose schema design, indexes and aggregation for ratings
- Streaming uploads to Cloudinary with Multer memory storage
- React context for auth and protected routes

## Future improvements

- OTP phone verification
- In-app chat and booking
- Map-based search by distance
- Multi-language UI (Hindi and regional languages)
