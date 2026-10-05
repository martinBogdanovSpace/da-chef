// The in-app page to continue to after logging in, from ?next=; only same-site paths are allowed.
export function nextPath(fallback = "/recipes"): string {
  if (typeof window === "undefined") return fallback;
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

// Keeps ?next= when switching between the login and signup pages.
export function withNext(href: string): string {
  if (typeof window === "undefined") return href;
  const next = new URLSearchParams(window.location.search).get("next");
  return next ? `${href}?next=${encodeURIComponent(next)}` : href;
}
