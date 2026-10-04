"use client";

import { useTransition } from "react";
import { LOCALES } from "@/lib/i18n/dictionaries";
import { useLocale } from "@/lib/i18n/client";
import { setLanguage } from "@/lib/i18n/actions";

export function LanguageSwitcher() {
  const current = useLocale();
  const [isPending, startTransition] = useTransition();

  return (
    <div className="inline-flex rounded-xl border border-line bg-surface p-1 shadow-sm">
      {LOCALES.map(({ code, label }) => (
        <button
          key={code}
          type="button"
          disabled={isPending}
          onClick={() => startTransition(() => setLanguage(code))}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
            current === code ? "bg-forest text-white" : "text-muted hover:bg-cream-200"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
