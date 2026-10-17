"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import Link from "next/link";
import { ChefHat } from "lucide-react";
import { useT } from "@/lib/i18n/client";

export default function Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const t = useT();
  useEffect(() => {
    console.error(error);
    // Server errors (those with a digest) are already reported from the server.
    if (!error.digest) Sentry.captureException(error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-cream px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-terracotta text-white">
        <ChefHat className="h-6 w-6" />
      </span>
      <h1 className="mt-4 font-serif text-3xl font-semibold tracking-tight text-ink">{t.errors.errorTitle}</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">{t.errors.errorBody}</p>
      {/* Matches the error in the server logs. */}
      {error.digest && <p className="mt-2 font-mono text-xs text-faint">{error.digest}</p>}
      <div className="mt-8 flex gap-3">
        <button
          onClick={() => retry()}
          className="rounded-xl bg-forest px-6 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-forest-dark"
        >
          {t.errors.retry}
        </button>
        <Link
          href="/"
          className="rounded-xl border border-line-strong bg-surface px-6 py-3 text-base font-semibold text-ink transition hover:bg-cream-200"
        >
          {t.errors.home}
        </Link>
      </div>
    </main>
  );
}
