import type { QueryResultRow } from "pg";
import type { SearchWorkersQuery, WorkerSearchResult } from "@mystri/shared-types";
import { getDatabasePool } from "../config/database.js";

import { toProfile, type WorkerRow } from "./worker.service.js";

interface WorkerSearchRow extends WorkerRow {
  distance_m: number | null;
  total_count: number;
}

interface SkillCountRow extends QueryResultRow {
  name: string;
  worker_count: number;
}

interface CityCountRow extends QueryResultRow {
  name: string;
  worker_count: number;
}

export interface WorkerSearchPage {
  workers: WorkerSearchResult[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pageCount: number;
  };
}

export async function searchWorkersByQuery(filters: SearchWorkersQuery): Promise<WorkerSearchPage> {
  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  const offset = (page - 1) * limit;
  const values = [
    filters.skill?.trim() || null,
    filters.city?.trim() || null,
    filters.locality?.trim() || null,
    filters.minRating ?? null,
    filters.availableOnly ?? false,
    limit,
    offset,
    filters.latitude ?? null,
    filters.longitude ?? null
  ];

  const result = await getDatabasePool().query<WorkerSearchRow>(
    `
      SELECT
        u.id,
        u.name,
        w.skill_category,
        w.skill_tags,
        w.years_experience,
        w.city,
        w.locality,
        w.daily_rate_inr,
        w.hourly_rate_inr,
        w.availability_status,
        w.rating_avg,
        w.total_reviews,
        w.verification_status,
        w.is_demo,
        w.profile_photo_url,
        w.work_photo_urls,
        w.bio,
        CASE
          WHEN $8::double precision IS NULL OR $9::double precision IS NULL OR w.location IS NULL THEN NULL
          ELSE ST_Distance(
            w.location,
            ST_SetSRID(ST_MakePoint($9::double precision, $8::double precision), 4326)::geography
          )
        END AS distance_m,
        COUNT(*) OVER()::integer AS total_count
      FROM workers AS w
      JOIN users AS u ON u.id = w.id
      WHERE u.is_active = TRUE
        AND u.profile_completed = TRUE
        AND w.is_suspended = FALSE AND (w.verification_status = 'verified' OR w.is_demo)
        AND ($1::text IS NULL OR LOWER(w.skill_category) = LOWER($1))
        AND ($2::text IS NULL OR LOWER(w.city) = LOWER($2))
        AND ($3::text IS NULL OR STRPOS(LOWER(COALESCE(w.locality, '')), LOWER($3)) > 0)
        AND ($4::numeric IS NULL OR w.rating_avg >= $4)
        AND (NOT $5::boolean OR w.availability_status = 'available')
      ORDER BY
        CASE WHEN w.featured_until >= CURRENT_DATE THEN 0 ELSE 1 END,
        CASE w.verification_status WHEN 'verified' THEN 0 WHEN 'submitted' THEN 1 ELSE 2 END,
        w.rating_avg DESC,
        distance_m ASC NULLS LAST,
        u.name ASC, w.id ASC
      LIMIT $6 OFFSET $7
    `,
    values
  );

  const total = Number(result.rows[0]?.total_count ?? 0);
  const workers = result.rows.map((row) => ({
    ...toProfile(row),
    ...(row.distance_m === null ? {} : { distanceMeters: Number(row.distance_m) })
  }));

  return {
    workers,
    pagination: {
      page,
      limit,
      total,
      pageCount: Math.ceil(total / limit)
    }
  };
}

export async function listSkillCategories() {
  const result = await getDatabasePool().query<SkillCountRow>(`
    SELECT w.skill_category AS name, COUNT(*)::integer AS worker_count
    FROM workers AS w
    JOIN users AS u ON u.id = w.id
    WHERE u.is_active = TRUE
      AND u.profile_completed = TRUE
      AND w.is_suspended = FALSE AND (w.verification_status = 'verified' OR w.is_demo)
    GROUP BY w.skill_category
    ORDER BY worker_count DESC, w.skill_category ASC
    LIMIT 50
  `);

  return result.rows.map((row) => ({ name: row.name, workerCount: row.worker_count }));
}

export async function autocompleteCities(prefix?: string) {
  const normalizedPrefix = prefix?.trim() || null;
  const result = await getDatabasePool().query<CityCountRow>(
    `
      SELECT w.city AS name, COUNT(*)::integer AS worker_count
      FROM workers AS w
      JOIN users AS u ON u.id = w.id
      WHERE u.is_active = TRUE
        AND u.profile_completed = TRUE
        AND w.is_suspended = FALSE AND (w.verification_status = 'verified' OR w.is_demo)
        AND ($1::text IS NULL OR LEFT(LOWER(w.city), LENGTH($1)) = LOWER($1))
      GROUP BY w.city
      ORDER BY worker_count DESC, w.city ASC
      LIMIT 10
    `,
    [normalizedPrefix]
  );

  return result.rows.map((row) => ({ name: row.name, workerCount: row.worker_count }));
}
