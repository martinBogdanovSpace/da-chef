"use client";

import { useState, useTransition } from "react";
import { LoaderCircle, RefreshCw, Sparkles } from "lucide-react";
import { estimateNutrition } from "@/app/(app)/recipes/actions";
import { useT } from "@/lib/i18n/client";
import type { Nutrition } from "@/lib/nutrition";

export function NutritionCard({ id, nutrition }: { id: string; nutrition: Nutrition | null }) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function estimate() {
    setError(null);
    startTransition(async () => {
      const result = await estimateNutrition(id);
      if ("error" in result) setError(t.nutrition.errors[result.error]);
    });
  }

  const tiles = nutrition
    ? [
        { label: t.nutrition.kcal, value: String(nutrition.kcal), strong: true },
        { label: t.nutrition.protein, value: t.nutrition.grams(nutrition.protein) },
        { label: t.nutrition.fat, value: t.nutrition.grams(nutrition.fat) },
        { label: t.nutrition.carbs, value: t.nutrition.grams(nutrition.carbs) },
      ]
    : [];

  return (
    <section className="mt-10 rounded-[18px] bg-cream-200 px-5 py-[18px]">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[13px] font-semibold tracking-wide text-subtle">{t.nutrition.title}</h2>
        {nutrition && <span className="text-xs text-subtle">{t.nutrition.perServing}</span>}
      </div>

      {nutrition ? (
        <>
          <dl className="mt-3 grid grid-cols-4 gap-2">
            {tiles.map((tile) => (
              <div key={tile.label} className="flex flex-col-reverse">
                <dt className="truncate text-xs text-subtle">{tile.label}</dt>
                <dd className="font-serif text-[22px] font-medium tabular-nums">{tile.value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-xs text-subtle">{t.nutrition.note}</p>
            <button
              type="button"
              onClick={estimate}
              disabled={isPending}
              className="flex h-9 shrink-0 items-center gap-1.5 text-[13px] font-semibold text-ember hover:text-ember-dark disabled:opacity-50"
            >
              {isPending ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              {t.nutrition.recalculate}
            </button>
          </div>
        </>
      ) : (
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="text-sm leading-relaxed text-muted">{t.nutrition.hint}</p>
          <button
            type="button"
            onClick={estimate}
            disabled={isPending}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-4 text-sm font-semibold hover:bg-cream disabled:opacity-60"
          >
            {isPending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-ember" />}
            {isPending ? t.nutrition.estimating : t.nutrition.estimate}
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm font-medium text-danger">{error}</p>}
    </section>
  );
}
