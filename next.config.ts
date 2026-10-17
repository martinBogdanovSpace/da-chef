import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  /* config options here */
};

// Uploads source maps for readable stack traces when SENTRY_AUTH_TOKEN is set (on Vercel);
// without it the build skips the upload.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG ?? "da-chef",
  project: process.env.SENTRY_PROJECT ?? "da-chef",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
});
