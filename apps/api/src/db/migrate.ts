import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { closeDatabaseConnection, getDatabasePool } from "../config/database.js";

const migrationsDirectory = fileURLToPath(new URL("../../migrations/", import.meta.url));

export async function runDatabaseMigrations() {
  const pool = getDatabasePool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const migrationFiles = (await readdir(migrationsDirectory))
    .filter((name) => /^\d+_[a-z0-9_-]+\.sql$/i.test(name))
    .sort();

  for (const name of migrationFiles) {
    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext('mystri_migrations'))");

      const result = await client.query<{ name: string }>(
        "SELECT name FROM schema_migrations WHERE name = $1",
        [name]
      );

      if (result.rowCount) {
        await client.query("COMMIT");
        continue;
      }

      const sql = await readFile(join(migrationsDirectory, name), "utf8");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
      await client.query("COMMIT");
      console.log(`Applied database migration: ${name}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}

try {
  await runDatabaseMigrations();
} catch (error) {
  console.error("Database migration failed:", error);
  process.exitCode = 1;
} finally {
  await closeDatabaseConnection();
}
