import { prisma } from "@/lib/prisma";

const WINDOW_MS = 60_000;

// Requests per user per minute, from the environment; 0 or unset turns the limit off.
const LIMIT_ENV = {
  chat: "RATE_LIMIT_CHAT_PER_MINUTE",
  ai: "RATE_LIMIT_AI_PER_MINUTE", // nutrition estimates, AI week plans
} as const;

export type RateLimitKind = keyof typeof LIMIT_ENV;

function limitFor(kind: RateLimitKind): number {
  const value = Number(process.env[LIMIT_ENV[kind]] ?? 0);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

// Records the request and says whether the user is over the limit.
export async function isRateLimited(kind: RateLimitKind, userId: string): Promise<boolean> {
  const limit = limitFor(kind);
  if (limit === 0) return false;
  return isOverLimit(`${kind}:${userId}`, limit, WINDOW_MS);
}

// Records a hit for `key` and says whether it already had `limit` hits in the last `windowMs`.
// Stored in the database so the limit holds across server instances; requests arriving at the
// same instant may slip one over.
export async function isOverLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  await prisma.rateLimitHit.deleteMany({ where: { key, createdAt: { lt: new Date(Date.now() - windowMs) } } });
  if ((await prisma.rateLimitHit.count({ where: { key } })) >= limit) return true;
  await prisma.rateLimitHit.create({ data: { key } });
  return false;
}

// The visitor's IP, as reported by Vercel's proxy; "unknown" when running without one.
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip") || "unknown";
}
