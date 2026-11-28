// A same-site path to continue to, or the fallback. Browsers read "/\evil.com" and "/<tab>/evil.com"
// like "//evil.com" (another site), so the value is parsed as a URL and must stay on this origin.
export function safeNextPath(next: string | null | undefined, fallback = "/recipes"): string {
  if (!next || !next.startsWith("/")) return fallback;
  try {
    const base = "http://same.origin";
    const url = new URL(next, base);
    return url.origin === base ? url.pathname + url.search + url.hash : fallback;
  } catch {
    return fallback;
  }
}

// The in-app page to continue to after logging in, from ?next=; only same-site paths are allowed.
export function nextPath(fallback = "/recipes"): string {
  if (typeof window === "undefined") return fallback;
  return safeNextPath(new URLSearchParams(window.location.search).get("next"), fallback);
}

// Keeps ?next= when switching between the login and signup pages.
export function withNext(href: string): string {
  if (typeof window === "undefined") return href;
  const next = new URLSearchParams(window.location.search).get("next");
  return next ? `${href}?next=${encodeURIComponent(next)}` : href;
}
