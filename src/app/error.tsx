"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import Link from "next/link";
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
      <span
        aria-hidden="true"
        className="flex h-[120px] w-[120px] items-center justify-center rounded-full bg-[#fffbf5] font-serif text-[52px] font-medium text-ember shadow-[inset_0_0_0_10px_#f3e6d3,inset_0_0_0_11px_#e3d5c6]"
      >
        !
      </span>
      <h1 className="mt-6 font-serif text-[28px] font-medium">{t.errors.errorTitle}</h1>
      <p className="mt-2.5 max-w-xs text-[15px] leading-relaxed text-subtle">{t.errors.errorBody}</p>
      {/* Matches the error in the server logs. */}
      {error.digest && <p className="mt-2 font-mono text-xs text-faint">{error.digest}</p>}
      <div className="mt-7 grid w-full max-w-xs grid-cols-2 gap-2.5">
        <button
          onClick={() => retry()}
          className="h-[52px] rounded-[14px] bg-ember text-base font-semibold text-cream hover:bg-ember-dark"
        >
          {t.errors.retry}
        </button>
        <Link
          href="/"
          className="flex h-[52px] items-center justify-center rounded-[14px] border border-line-strong text-[15px] font-medium hover:bg-cream-200"
        >
          {t.errors.home}
        </Link>
      </div>
    </main>
  );
}
