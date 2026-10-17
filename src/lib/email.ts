// Sends mail through Resend's HTTP API. Needs RESEND_API_KEY; EMAIL_FROM must be on a domain
// verified in Resend (the default test sender only delivers to the Resend account's own address).

const RESEND_URL = "https://api.resend.com/emails";
const DEFAULT_FROM = "da chef <onboarding@resend.dev>";

export function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY);
}

export async function sendEmail(message: { to: string; subject: string; text: string; html: string }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("Email is not configured (set RESEND_API_KEY)");
  const res = await fetch(RESEND_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from: process.env.EMAIL_FROM || DEFAULT_FROM, ...message }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Resend request failed (${res.status}): ${detail.slice(0, 300)}`);
  }
}

// The site's public address for links in emails. Not taken from the request's Host header, which
// a visitor controls; falls back to it only in local development.
export function appUrl(req: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return new URL(req.url).origin;
}
