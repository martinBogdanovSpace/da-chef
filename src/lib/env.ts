// Settings the app checks when the server starts. Missing required ones stop a production server
// with a clear message instead of failing on the first login; missing optional ones only switch a
// feature off, so they're logged once.

const REQUIRED = ["DATABASE_URL", "AUTH_SECRET"] as const;

const OPTIONAL: { names: string[]; feature: string }[] = [
  { names: ["GROQ_API_KEY", "GEMINI_API_KEY"], feature: "AI features (chat, nutrition, AI plan, price matching)" },
  { names: ["RESEND_API_KEY"], feature: "password reset emails" },
  { names: ["RATE_LIMIT_CHAT_PER_MINUTE"], feature: "the chat rate limit" },
  { names: ["RATE_LIMIT_AI_PER_MINUTE"], feature: "the AI rate limit" },
  { names: ["NEXT_PUBLIC_SENTRY_DSN"], feature: "error reporting to Sentry" },
];

export function checkEnvironment(env: Record<string, string | undefined> = process.env) {
  const missing = REQUIRED.filter((name) => !env[name]);
  if (missing.length > 0 && env.NODE_ENV === "production") {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}. Set them in Vercel and redeploy.`);
  }
  for (const { names, feature } of OPTIONAL) {
    if (names.every((name) => !env[name])) {
      console.warn(`[env] ${names.join(" or ")} not set: ${feature} off.`);
    }
  }
}
