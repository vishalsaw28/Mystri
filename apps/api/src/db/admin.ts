import { closeDatabaseConnection, getDatabasePool } from "../config/database.js";
import { normalizeIndianPhone } from "../utils/phone.js";

// Operators can enroll a separate admin number without exposing a promotion endpoint.
try {
  const phone = normalizeIndianPhone(process.env.ADMIN_PHONE ?? "");
  const result = await getDatabasePool().query(
    `INSERT INTO users (phone, name, role, profile_completed)
     VALUES ($1, 'Mystri admin', 'admin', TRUE) ON CONFLICT (phone) DO NOTHING`,
    [phone]
  );
  if (!result.rowCount) throw new Error("Choose a phone number with no existing account.");
  console.log("Admin enrolled. Sign in with the registered phone number.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Could not enroll admin");
  process.exitCode = 1;
} finally {
  await closeDatabaseConnection();
}
