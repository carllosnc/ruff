import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../env";

interface TokenBucket {
  tokens: number;
  lastRefill: number;
}

export interface RateLimitOptions {
  bucket: string;
  capacity: number;
  refillPerSec: number;
}

const buckets = new Map<string, TokenBucket>();
const MAX_BUCKETS = 2000;
const STALE_MS = 10 * 60 * 1000;

function getClientIp(req: Request): string {
  const cfIp = req.headers.get("CF-Connecting-IP")?.trim();
  if (cfIp) return cfIp;

  const forwarded = req.headers.get("X-Forwarded-For")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;

  return "unknown";
}

function pruneStaleBuckets(now: number): void {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, state] of buckets) {
    if (now - state.lastRefill > STALE_MS) {
      buckets.delete(key);
    }
  }
}

export function consumeIpRateLimit(
  ip: string,
  { bucket, capacity, refillPerSec }: RateLimitOptions,
  now = Date.now()
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  pruneStaleBuckets(now);

  const key = `${bucket}:${ip}`;
  const current = buckets.get(key) ?? {
    tokens: capacity,
    lastRefill: now,
  };

  const elapsedSec = Math.max(0, (now - current.lastRefill) / 1000);
  const refilled = Math.min(capacity, current.tokens + elapsedSec * refillPerSec);

  if (refilled < 1) {
    buckets.set(key, { tokens: refilled, lastRefill: now });
    const retryAfterSec = Math.max(1, Math.ceil((1 - refilled) / refillPerSec));
    return { allowed: false, retryAfterSec };
  }

  buckets.set(key, { tokens: refilled - 1, lastRefill: now });
  return { allowed: true };
}

export function rateLimit(options: RateLimitOptions): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const ip = getClientIp(c.req.raw);
    const result = consumeIpRateLimit(ip, options);
    if (!result.allowed) {
      c.header("Retry-After", String(result.retryAfterSec));
      return c.json({ error: "Too many requests. Please wait a moment." }, 429);
    }
    await next();
  };
}
