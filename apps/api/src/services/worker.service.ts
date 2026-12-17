import type { QueryResultRow } from "pg";
import type { AvailabilityStatus, WorkerProfile } from "@mystri/shared-types";
import { getDatabasePool } from "../config/database.js";
import { transaction } from "../db/transaction.js";
import { HttpError } from "../utils/http-error.js";

export interface WorkerProfileInput {
  skillCategory: string;
  skillTags: string[];
  yearsExperience: number;
  city: string;
  locality?: string | undefined;
  latitude?: number | undefined;
  longitude?: number | undefined;
  dailyRateInr?: number | undefined;
  hourlyRateInr?: number | undefined;
  availabilityStatus: AvailabilityStatus;
  bio?: string | undefined;
}

export type WorkerProfilePatch = {
  [K in keyof WorkerProfileInput]?: WorkerProfileInput[K] | undefined;
};

export interface WorkerRow extends QueryResultRow {
  id: string;
  name: string;
  skill_category: string;
  skill_tags: string[];
  years_experience: number;
  city: string;
  locality: string | null;
  daily_rate_inr: number | null;
  hourly_rate_inr: number | null;
  availability_status: AvailabilityStatus;
  rating_avg: string;
  total_reviews: number;
  verification_status: WorkerProfile["verificationStatus"];
  is_demo: boolean;
  profile_photo_url: string | null;
  work_photo_urls: string[];
  bio: string | null;
}

export function toProfile(row: WorkerRow): WorkerProfile {
  return {
    id: row.id,
    name: row.name,
    skillCategory: row.skill_category,
    skillTags: row.skill_tags,
    yearsExperience: row.years_experience,
    city: row.city,
    availabilityStatus: row.availability_status,
    ratingAvg: Number(row.rating_avg),
    totalReviews: row.total_reviews,
    verificationStatus: row.verification_status,
    isDemo: row.is_demo,
    workPhotoUrls: row.work_photo_urls,
    ...(row.locality === null ? {} : { locality: row.locality }),
    ...(row.daily_rate_inr === null ? {} : { dailyRateInr: row.daily_rate_inr }),
    ...(row.hourly_rate_inr === null ? {} : { hourlyRateInr: row.hourly_rate_inr }),
    ...(row.profile_photo_url === null ? {} : { profilePhotoUrl: row.profile_photo_url }),
    ...(row.bio === null ? {} : { bio: row.bio })
  };
}

export const workerColumns = `w.is_suspended, u.id, u.name, w.skill_category, w.skill_tags, w.years_experience, w.city,
  w.locality, w.daily_rate_inr, w.hourly_rate_inr, w.availability_status, w.rating_avg, w.total_reviews,
  w.verification_status, w.is_demo, w.profile_photo_url, w.work_photo_urls, w.bio`;
export const workerSelect =
  "SELECT " + workerColumns + " FROM workers AS w JOIN users AS u ON u.id = w.id";

export async function createOrReplaceWorkerProfile(
  userId: string,
  input: WorkerProfileInput
): Promise<WorkerProfile> {
  return transaction(async (client) => {
    const account = await client.query<{ name: string | null }>(
      "SELECT name FROM users WHERE id = $1 AND role = 'worker' AND profile_completed = TRUE AND is_active = TRUE FOR UPDATE",
      [userId]
    );
    if (!account.rows[0]?.name) {
      throw new HttpError(403, "Complete worker account setup before creating this profile");
    }

    await client.query(
      `INSERT INTO workers (
        id, skill_category, skill_tags, years_experience, city, locality, location,
        daily_rate_inr, hourly_rate_inr, availability_status, bio
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        ST_SetSRID(ST_MakePoint($12::double precision, $11::double precision), 4326)::geography,
        $7, $8, $9, $10
      ) ON CONFLICT (id) DO UPDATE SET
        skill_category = EXCLUDED.skill_category, skill_tags = EXCLUDED.skill_tags,
        years_experience = EXCLUDED.years_experience, city = EXCLUDED.city,
        locality = EXCLUDED.locality, location = EXCLUDED.location,
        daily_rate_inr = EXCLUDED.daily_rate_inr, hourly_rate_inr = EXCLUDED.hourly_rate_inr,
        availability_status = EXCLUDED.availability_status, bio = EXCLUDED.bio,
        verification_status = 'submitted', updated_at = NOW()
      WHERE NOT workers.is_suspended`,
      [
        userId,
        input.skillCategory,
        input.skillTags,
        input.yearsExperience,
        input.city,
        input.locality ?? null,
        input.dailyRateInr ?? null,
        input.hourlyRateInr ?? null,
        input.availabilityStatus,
        input.bio ?? null,
        input.latitude ?? null,
        input.longitude ?? null
      ]
    );

    const result = await client.query<WorkerRow>(
      workerSelect + " WHERE w.id = $1 AND NOT w.is_suspended",
      [userId]
    );
    if (!result.rows[0]) throw new HttpError(403, "This listing is suspended");
    return toProfile(result.rows[0]);
  });
}

export async function updateWorkerProfile(
  userId: string,
  patch: WorkerProfilePatch
): Promise<WorkerProfile> {
  const values: unknown[] = [userId];
  const assignments: string[] = [];
  const addAssignment = (column: string, value: unknown) => {
    values.push(value);
    assignments.push(column + " = $" + values.length);
  };

  if (patch.skillCategory !== undefined) addAssignment("skill_category", patch.skillCategory);
  if (patch.skillTags !== undefined) addAssignment("skill_tags", patch.skillTags);
  if (patch.yearsExperience !== undefined) addAssignment("years_experience", patch.yearsExperience);
  if (patch.city !== undefined) addAssignment("city", patch.city);
  if (patch.locality !== undefined) addAssignment("locality", patch.locality);
  if (patch.dailyRateInr !== undefined) addAssignment("daily_rate_inr", patch.dailyRateInr);
  if (patch.hourlyRateInr !== undefined) addAssignment("hourly_rate_inr", patch.hourlyRateInr);
  if (patch.availabilityStatus !== undefined)
    addAssignment("availability_status", patch.availabilityStatus);
  if (patch.bio !== undefined) addAssignment("bio", patch.bio);

  if (patch.latitude !== undefined && patch.longitude !== undefined) {
    values.push(patch.latitude, patch.longitude);
    assignments.push(
      "location = ST_SetSRID(ST_MakePoint($" +
        values.length +
        "::double precision, $" +
        (values.length - 1) +
        "::double precision), 4326)::geography"
    );
  }

  if (assignments.length === 0) {
    throw new HttpError(400, "Provide at least one worker profile field to update");
  }
  if (Object.keys(patch).some((key) => key !== "availabilityStatus"))
    assignments.push("verification_status = 'submitted'");
  assignments.push("updated_at = NOW()");

  const result = await getDatabasePool().query<WorkerRow>(
    `UPDATE workers AS w SET ${assignments.join(", ")}
       FROM users AS u WHERE w.id = $1 AND NOT w.is_suspended AND u.id = w.id
       AND u.role = 'worker' AND u.is_active = TRUE RETURNING ${workerColumns}`,
    values
  );
  if (!result.rows[0]) {
    throw new HttpError(404, "Worker profile not found");
  }
  return toProfile(result.rows[0]);
}

export async function getWorkerProfile(workerId: string, owner = false): Promise<WorkerProfile> {
  const result = await getDatabasePool().query<WorkerRow>(
    workerSelect +
      " WHERE w.id = $1 AND u.is_active = TRUE AND w.is_suspended = FALSE AND ($2::boolean OR w.verification_status = 'verified' OR w.is_demo)",
    [workerId, owner]
  );
  if (!result.rows[0]) {
    throw new HttpError(404, "Worker profile not found");
  }
  return toProfile(result.rows[0]);
}
