// Checks shared by sign-up and log-in.

export const MIN_PASSWORD_LENGTH = 8;
// bcrypt only looks at the first 72 bytes anyway; this just keeps huge inputs out.
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_NAME_LENGTH = 100;
const MAX_EMAIL_LENGTH = 254;

// Emails are stored trimmed and lowercased, so "Ivan@x.com" and "ivan@x.com" are one account.
export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length > MAX_EMAIL_LENGTH || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}
