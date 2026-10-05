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

// Records the request and says whether the user is over the limit. Stored in the database so the
// limit holds across server instances; requests arriving at the same instant may slip one over.
export async function isRateLimited(kind: RateLimitKind, userId: string): Promise<boolean> {
  const limit = limitFor(kind);
  if (limit === 0) return false;

  const key = `${kind}:${userId}`;
  await prisma.rateLimitHit.deleteMany({ where: { key, createdAt: { lt: new Date(Date.now() - WINDOW_MS) } } });
  if ((await prisma.rateLimitHit.count({ where: { key } })) >= limit) return true;
  await prisma.rateLimitHit.create({ data: { key } });
  return false;
}
