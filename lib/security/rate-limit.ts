import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

// Serverless functions (Vercel) don't share memory across instances, so an
// in-process counter would let attackers bypass limits just by hitting a
// different instance. Upstash Redis gives us a durable shared counter.
// In local dev without Upstash configured, we fail open (no limiting)
// rather than block development -- production must set these env vars.
const redis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
      })
    : null;

function makeLimiter(requests: number, window: `${number} ${"s" | "m" | "h"}`) {
  if (!redis) return null;
  return new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(requests, window),
    analytics: true,
  });
}

// Intake chat: generous enough for a real conversation, tight enough to
// blunt scripted abuse of the Claude-backed endpoint (cost + spam leads).
export const intakeLimiter = makeLimiter(30, "1 m");

// Auth endpoints (login/signup/password reset): classic brute-force guard.
export const authLimiter = makeLimiter(10, "1 m");

// Lead submission: one consumer shouldn't be generating dozens of leads a
// minute from the same IP.
export const submitLimiter = makeLimiter(5, "1 m");

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
}

export async function checkRateLimit(
  limiter: Ratelimit | null,
  identifier: string
): Promise<RateLimitResult> {
  if (!limiter) {
    return { success: true, limit: Infinity, remaining: Infinity };
  }
  const result = await limiter.limit(identifier);
  return { success: result.success, limit: result.limit, remaining: result.remaining };
}

// Best-effort client identifier for rate limiting. Vercel sets x-forwarded-for;
// fall back to a constant bucket if it's ever missing (e.g. local dev)
// rather than throwing.
export function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) return forwardedFor.split(",")[0].trim();
  return "unknown";
}
