import { createHash } from "node:crypto";
import { Redis } from "ioredis";
import { env } from "../config/env.js";
import { HttpError } from "../utils/http-error.js";

export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  connectTimeout: 3000,
  enableOfflineQueue: false,
  maxRetriesPerRequest: 1,
  retryStrategy: (attempt) => (attempt <= 2 ? 100 : null)
});

redis.on("error", (error) => {
  if (env.NODE_ENV !== "production") {
    console.warn("Redis OTP rate limiter unavailable:", error.message);
  }
});

const localCounters = new Map<string, { count: number; expiresAt: number }>();
const rateLimitScript = [
  "local phoneCount = redis.call('INCR', KEYS[1])",
  "if phoneCount == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end",
  "local ipCount = redis.call('INCR', KEYS[2])",
  "if ipCount == 1 then redis.call('EXPIRE', KEYS[2], ARGV[1]) end",
  "if phoneCount > tonumber(ARGV[2]) or ipCount > tonumber(ARGV[3]) then return 0 end",
  "return 1"
].join("\n");

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function consumeLocal(key: string, ttlSeconds: number): number {
  const now = Date.now();
  if (localCounters.size > 2_000) {
    for (const [counterKey, counter] of localCounters) {
      if (counter.expiresAt <= now) localCounters.delete(counterKey);
    }
  }
  const current = localCounters.get(key);
  if (!current || current.expiresAt <= now) {
    localCounters.set(key, { count: 1, expiresAt: now + ttlSeconds * 1000 });
    return 1;
  }
  current.count += 1;
  return current.count;
}

export async function enforceOtpSendLimit(phone: string, ipAddress: string): Promise<void> {
  const windowSeconds = 10 * 60;
  const prefix = env.NODE_ENV === "test" ? "mystri:test:" + process.pid + ":" : "mystri:";
  const phoneKey = prefix + "otp:phone:" + digest(phone);
  const ipKey = prefix + "otp:ip:" + digest(ipAddress || "unknown");
  let allowed: number;

  try {
    if (redis.status === "wait" || redis.status === "end") {
      await redis.connect();
    }

    allowed = Number(
      await redis.eval(rateLimitScript, 2, phoneKey, ipKey, String(windowSeconds), "3", "20")
    );
  } catch (error) {
    if (env.NODE_ENV !== "development") {
      throw new HttpError(503, "OTP service is temporarily unavailable");
    }

    const phoneCount = consumeLocal(phoneKey, windowSeconds);
    const ipCount = consumeLocal(ipKey, windowSeconds);
    allowed = phoneCount <= 3 && ipCount <= 20 ? 1 : 0;
    if (error instanceof Error) {
      console.warn("Using the in-process OTP rate limiter in development");
    }
  }

  if (allowed !== 1) {
    throw new HttpError(429, "Too many OTP requests. Try again in a few minutes");
  }
}
