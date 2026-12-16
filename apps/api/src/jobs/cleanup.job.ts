import { getDatabasePool } from "../config/database.js";

export async function runCleanupJob() {
  const client = await getDatabasePool().connect();

  try {
    await client.query("BEGIN");
    const otpResult = await client.query(
      "DELETE FROM otp_logs WHERE expires_at < NOW() - INTERVAL '1 day' OR (is_used = TRUE AND created_at < NOW() - INTERVAL '1 day')"
    );
    const sessionResult = await client.query(
      "DELETE FROM refresh_sessions WHERE expires_at < NOW() OR revoked_at < NOW() - INTERVAL '30 days'"
    );
    await client.query("COMMIT");

    return {
      ok: true,
      removedOtpLogs: otpResult.rowCount ?? 0,
      removedRefreshSessions: sessionResult.rowCount ?? 0
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
