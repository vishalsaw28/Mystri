import { closeDatabaseConnection, getDatabasePool } from "../config/database.js";
import { env } from "../config/env.js";

const demoWorkers = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    phone: "+910000000001",
    name: "Aarav Rao",
    locality: "Koramangala",
    yearsExperience: 8,
    tags: ["Leak repair", "Pipe fitting", "Bathroom fittings"],
    dailyRateInr: 800,
    availability: "available",
    rating: 0,
    reviews: 0,
    bio: "Sample profile · 8 years of plumbing and bathroom fitting experience."
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    phone: "+910000000002",
    name: "Ramesh Kumar",
    locality: "Whitefield",
    yearsExperience: 5,
    tags: ["Tap repair", "Water tanks", "Leak repair"],
    hourlyRateInr: 350,
    availability: "tomorrow",
    rating: 0,
    reviews: 0,
    bio: "Sample profile · Handles everyday plumbing repairs and water tank fittings."
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    phone: "+910000000003",
    name: "Manjunath N.",
    locality: "Jayanagar",
    yearsExperience: 12,
    tags: ["Pipe fitting", "Bathroom renovation", "Drainage"],
    dailyRateInr: 950,
    availability: "available",
    rating: 0,
    reviews: 0,
    bio: "Sample profile · Experienced with home plumbing, drainage and pipe installation."
  }
];

async function seedDemoWorkers() {
  if (env.NODE_ENV === "production") {
    throw new Error("Demo profile seeds are disabled in production");
  }

  const client = await getDatabasePool().connect();
  try {
    await client.query("BEGIN");
    for (const worker of demoWorkers) {
      await client.query(
        `INSERT INTO users (id, phone, role, name, profile_completed, is_active)
         VALUES ($1, $2, 'worker', $3, TRUE, TRUE) ON CONFLICT (id) DO NOTHING`,
        [worker.id, worker.phone, worker.name]
      );
      await client.query(
        `INSERT INTO workers (
           id, skill_category, skill_tags, years_experience, city, locality, daily_rate_inr,
           hourly_rate_inr, availability_status, rating_avg, total_reviews,
           verification_status, work_photo_urls, bio, is_demo
         ) VALUES ($1, 'Plumber', $2, $3, 'Bengaluru', $4, $5, $6, $7, $8, $9, 'unverified', '{}', $10, TRUE)
         ON CONFLICT (id) DO NOTHING`,
        [
          worker.id,
          worker.tags,
          worker.yearsExperience,
          worker.locality,
          worker.dailyRateInr ?? null,
          worker.hourlyRateInr ?? null,
          worker.availability,
          worker.rating,
          worker.reviews,
          worker.bio
        ]
      );
    }
    await client.query("COMMIT");
    console.log(`Seeded ${demoWorkers.length} Bengaluru plumber demo profiles`);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

try {
  await seedDemoWorkers();
} catch (error) {
  console.error("Demo profile seeding failed:", error);
  process.exitCode = 1;
} finally {
  await closeDatabaseConnection();
}
