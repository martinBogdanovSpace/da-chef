import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry";
import { checkEnvironment } from "@/lib/env";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") checkEnvironment();
  if (process.env.NEXT_RUNTIME === "nodejs" || process.env.NEXT_RUNTIME === "edge") {
    Sentry.init(sentryOptions);
  }
}

// Errors from server components, route handlers and server actions.
export const onRequestError = Sentry.captureRequestError;
