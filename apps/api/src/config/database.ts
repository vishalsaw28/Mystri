import { Pool } from "pg";
import { env } from "./env.js";

const pool = env.POSTGRES_URL
  ? new Pool({
      connectionString: env.POSTGRES_URL,
      max: 10,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 30_000
    })
  : undefined;

pool?.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error);
});

export function getDatabasePool() {
  if (!pool) {
    throw new Error(
      "POSTGRES_URL is not configured. Copy .env.example to .env and set POSTGRES_URL."
    );
  }

  return pool;
}

export async function checkDatabaseConnection() {
  await getDatabasePool().query("SELECT 1");
}

export async function closeDatabaseConnection() {
  await pool?.end();
}
