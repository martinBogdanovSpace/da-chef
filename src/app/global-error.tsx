"use client";

import "./globals.css";
import * as Sentry from "@sentry/nextjs";
import { useEffect, useSyncExternalStore } from "react";
import { DEFAULT_LOCALE, LOCALE_COOKIE, dictionaries, isLocale, type Locale } from "@/lib/i18n/dictionaries";

// Replaces the root layout when that fails, so there are no providers here: the language comes
// from the same cookie the server reads.
function cookieLocale(): Locale {
  const value = document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${LOCALE_COOKIE}=`))
    ?.split("=")[1];
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

const noSubscribe = () => () => {};

export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  // The cookie doesn't change while this page is up, so there's nothing to subscribe to.
  const locale = useSyncExternalStore(noSubscribe, cookieLocale, () => DEFAULT_LOCALE);
  useEffect(() => {
    console.error(error);
    // Server errors (those with a digest) are already reported from the server.
    if (!error.digest) Sentry.captureException(error);
  }, [error]);
  const t = dictionaries[locale];

  return (
    <html lang={locale}>
      <body className="flex min-h-screen flex-col items-center justify-center bg-cream px-6 py-12 text-center font-sans text-ink">
        <title>da chef</title>
        <h1 className="font-serif text-3xl font-semibold tracking-tight">{t.errors.errorTitle}</h1>
        <p className="mt-2 max-w-sm text-sm text-muted">{t.errors.errorBody}</p>
        {error.digest && <p className="mt-2 font-mono text-xs text-faint">{error.digest}</p>}
        <button
          onClick={() => retry()}
          className="mt-8 rounded-xl bg-forest px-6 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-forest-dark"
        >
          {t.errors.retry}
        </button>
      </body>
    </html>
  );
}
