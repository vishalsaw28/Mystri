import { randomBytes, randomInt, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import type { PoolClient, QueryResultRow } from "pg";
import { SignJWT, jwtVerify } from "jose";
import type { User, UserRole } from "@mystri/shared-types";
import { env } from "../config/env.js";
import { getDatabasePool } from "../config/database.js";
import { HttpError } from "../utils/http-error.js";
import { maskPhone } from "../utils/phone.js";
import { enforceOtpSendLimit } from "./rate-limit.service.js";
import { deliverLoginCode } from "./sms.service.js";

const OTP_TTL_SECONDS = 10 * 60;
const OTP_MAX_ATTEMPTS = 5;
const REFRESH_TTL_DAYS = 30;
const accessTokenKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
const JWT_ISSUER = "mystri-api";
const JWT_AUDIENCE = "mystri-client";

interface UserRow extends QueryResultRow {
  id: string;
  phone: string;
  role: UserRole | null;
  name: string | null;
  profile_completed: boolean;
  is_active: boolean;
  created_at: Date;
}

interface OtpRow extends QueryResultRow {
  id: string;
  otp_hash: string;
  expires_at: Date;
  attempt_count: number;
}

interface RefreshRow extends UserRow {
  session_id: string;
}

export interface AuthContext {
  userId: string;
  role: UserRole | null;
  profileCompleted: boolean;
}

function userFromRow(row: UserRow): User {
  return {
    id: row.id,
    phone: row.phone,
    role: row.role,
    name: row.name,
    profileCompleted: row.profile_completed,
    isActive: row.is_active,
    createdAt: row.created_at.toISOString()
  };
}

function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function createRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

async function issueAccessToken(user: User): Promise<string> {
  return new SignJWT({ role: user.role, profileCompleted: user.profileCompleted })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(String(env.JWT_ACCESS_TTL_SECONDS) + "s")
    .sign(accessTokenKey);
}

export async function verifyAccessToken(token: string): Promise<AuthContext> {
  const { payload } = await jwtVerify(token, accessTokenKey, {
    issuer: JWT_ISSUER,
    algorithms: ["HS256"],
    audience: JWT_AUDIENCE
  });

  const role = payload.role;
  const validRole = role === "worker" || role === "consumer" || role === "admin";
  if (
    typeof payload.sub !== "string" ||
    (role !== null && !validRole) ||
    typeof payload.profileCompleted !== "boolean"
  ) {
    throw new Error("Invalid access token claims");
  }

  return {
    userId: payload.sub,
    role: role as UserRole | null,
    profileCompleted: payload.profileCompleted
  };
}

async function insertRefreshSession(client: PoolClient, userId: string): Promise<string> {
  const refreshToken = createRefreshToken();
  await client.query(
    "INSERT INTO refresh_sessions (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '" +
      REFRESH_TTL_DAYS +
      " days')",
    [userId, hashRefreshToken(refreshToken)]
  );
  return refreshToken;
}

export async function requestOtp(phone: string, ipAddress: string) {
  await enforceOtpSendLimit(phone, ipAddress);
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const otpHash = await bcrypt.hash(code, 10);
  const pool = getDatabasePool();
  const client = await pool.connect();
  let otpId: string;

  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))", [phone]);
    await client.query("UPDATE otp_logs SET is_used = TRUE WHERE phone = $1 AND is_used = FALSE", [
      phone
    ]);
    const inserted = await client.query<{ id: string }>(
      "INSERT INTO otp_logs (phone, otp_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '10 minutes') RETURNING id",
      [phone, otpHash]
    );
    otpId = inserted.rows[0]!.id;
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  try {
    await deliverLoginCode(phone, code);
  } catch (error) {
    await pool
      .query("UPDATE otp_logs SET is_used = TRUE WHERE id = $1", [otpId])
      .catch((updateError: unknown) => {
        console.error("Could not invalidate an undelivered OTP:", updateError);
      });
    throw error;
  }

  return {
    phone: maskPhone(phone),
    expiresInSeconds: OTP_TTL_SECONDS,
    deliveryMode: env.OTP_DELIVERY_MODE
  };
}

export async function verifyOtp(phone: string, code: string) {
  const pool = getDatabasePool();
  const client = await pool.connect();
  let user: User;
  let refreshToken: string;
  let accessToken: string;
  let transactionOpen = false;

  try {
    await client.query("BEGIN");
    transactionOpen = true;
    const otpResult = await client.query<OtpRow>(
      "SELECT id, otp_hash, expires_at, attempt_count FROM otp_logs WHERE phone = $1 AND is_used = FALSE ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
      [phone]
    );
    const otp = otpResult.rows[0];

    if (!otp || otp.expires_at.getTime() <= Date.now() || otp.attempt_count >= OTP_MAX_ATTEMPTS) {
      await client.query("COMMIT");
      transactionOpen = false;
      throw new HttpError(400, "OTP is invalid or expired");
    }

    const matches = await bcrypt.compare(code, otp.otp_hash);
    if (!matches) {
      const nextAttemptCount = otp.attempt_count + 1;
      await client.query(
        "UPDATE otp_logs SET attempt_count = $2::smallint, is_used = ($2::smallint >= $3::smallint) WHERE id = $1",
        [otp.id, nextAttemptCount, OTP_MAX_ATTEMPTS]
      );
      await client.query("COMMIT");
      transactionOpen = false;
      throw new HttpError(400, "OTP is invalid or expired");
    }

    await client.query("UPDATE otp_logs SET is_used = TRUE WHERE id = $1", [otp.id]);
    const userResult = await client.query<UserRow>(
      "INSERT INTO users (phone, last_login_at) VALUES ($1, NOW()) ON CONFLICT (phone) DO UPDATE SET last_login_at = NOW() WHERE users.is_active = TRUE RETURNING id, phone, role, name, profile_completed, is_active, created_at",
      [phone]
    );
    const row = userResult.rows[0];
    if (!row) {
      await client.query("COMMIT");
      transactionOpen = false;
      throw new HttpError(403, "This account is unavailable");
    }

    user = userFromRow(row);
    refreshToken = await insertRefreshSession(client, user.id);
    accessToken = await issueAccessToken(user);
    await client.query("COMMIT");
    transactionOpen = false;
  } catch (error) {
    if (transactionOpen) {
      await client.query("ROLLBACK").catch(() => undefined);
    }
    throw error;
  } finally {
    client.release();
  }

  return { user: user!, accessToken: accessToken!, refreshToken: refreshToken! };
}

export async function rotateRefreshToken(token: string) {
  const client = await getDatabasePool().connect();
  let user: User;
  let refreshToken: string;
  let accessToken: string;

  try {
    await client.query("BEGIN");
    const result = await client.query<RefreshRow>(
      "SELECT s.id AS session_id, u.id, u.phone, u.role, u.name, u.profile_completed, u.is_active, u.created_at FROM refresh_sessions AS s JOIN users AS u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW() AND u.is_active = TRUE FOR UPDATE OF s",
      [hashRefreshToken(token)]
    );
    const row = result.rows[0];
    if (!row) {
      throw new HttpError(401, "Session expired. Sign in again");
    }

    await client.query("UPDATE refresh_sessions SET revoked_at = NOW() WHERE id = $1", [
      row.session_id
    ]);
    user = userFromRow(row);
    refreshToken = await insertRefreshSession(client, user.id);
    accessToken = await issueAccessToken(user);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  return { user: user!, accessToken: accessToken!, refreshToken: refreshToken! };
}

export async function revokeRefreshToken(token: string | undefined): Promise<void> {
  if (!token) {
    return;
  }
  await getDatabasePool().query(
    "UPDATE refresh_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL",
    [hashRefreshToken(token)]
  );
}

export async function getUserById(userId: string): Promise<User> {
  const result = await getDatabasePool().query<UserRow>(
    "SELECT id, phone, role, name, profile_completed, is_active, created_at FROM users WHERE id = $1 AND is_active = TRUE",
    [userId]
  );
  if (!result.rows[0]) {
    throw new HttpError(401, "Account is unavailable");
  }
  return userFromRow(result.rows[0]);
}

export async function completeUserProfile(
  userId: string,
  name: string,
  role: "worker" | "consumer"
) {
  const client = await getDatabasePool().connect();
  let user: User;
  let accessToken: string;

  try {
    await client.query("BEGIN");
    const result = await client.query<UserRow>(
      "UPDATE users SET name = $2, role = $3, profile_completed = TRUE WHERE id = $1 AND is_active = TRUE AND NOT profile_completed AND role IS NULL RETURNING id, phone, role, name, profile_completed, is_active, created_at",
      [userId, name, role]
    );
    const row = result.rows[0];

    if (!row) {
      const existing = await client.query<{ role: UserRole | null; is_active: boolean }>(
        "SELECT role, is_active FROM users WHERE id = $1",
        [userId]
      );
      if (!existing.rows[0] || !existing.rows[0].is_active) {
        throw new HttpError(401, "Account is unavailable");
      }
      throw new HttpError(409, "This account is already set up");
    }

    if (role === "consumer") {
      await client.query(
        "INSERT INTO consumer_profiles (id) VALUES ($1) ON CONFLICT (id) DO NOTHING",
        [userId]
      );
    }

    user = userFromRow(row);
    accessToken = await issueAccessToken(user);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  return { user: user!, accessToken: accessToken! };
}
