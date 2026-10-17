import type * as Sentry from "@sentry/nextjs";

// Shared by the browser, Node and edge setups. Reports errors only (no tracing or replays), and
// only when NEXT_PUBLIC_SENTRY_DSN is set. Leaves out what could identify a user or carry their
// data: IPs, cookies (the session token), request bodies, query values and the AI chat.
export const sentryOptions: Sentry.BrowserOptions & Sentry.NodeOptions = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpBodies: [],
    urlQueryParams: false,
    databaseQueryData: false,
    genAI: { inputs: false, outputs: false },
  },
};
