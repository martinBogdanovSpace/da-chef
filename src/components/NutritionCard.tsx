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
    <section className="mt-8">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-serif text-xl font-semibold text-ink">{t.nutrition.title}</h2>
        {nutrition && <span className="text-xs font-medium text-subtle">{t.nutrition.perServing}</span>}
      </div>

      {nutrition ? (
        <>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {tiles.map((tile) => (
              <div key={tile.label} className="rounded-2xl border border-line bg-surface px-2 py-3 text-center">
                <p
                  className={`font-serif text-lg font-semibold tabular-nums ${tile.strong ? "text-terracotta-dark" : "text-ink"}`}
                >
                  {tile.value}
                </p>
                <p className="mt-0.5 truncate text-[11px] font-medium text-subtle">{tile.label}</p>
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="text-xs text-subtle">{t.nutrition.note}</p>
            <button
              type="button"
              onClick={estimate}
              disabled={isPending}
              className="flex shrink-0 items-center gap-1 text-xs font-semibold text-forest hover:underline disabled:opacity-50"
            >
              {isPending ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              {t.nutrition.recalculate}
            </button>
          </div>
        </>
      ) : (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-dashed border-line-strong px-4 py-3">
          <p className="text-sm text-muted">{t.nutrition.hint}</p>
          <button
            type="button"
            onClick={estimate}
            disabled={isPending}
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-forest px-3 py-2 text-sm font-semibold text-cream hover:bg-forest-dark disabled:opacity-60"
          >
            {isPending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {isPending ? t.nutrition.estimating : t.nutrition.estimate}
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-sm font-medium text-terracotta-dark">{error}</p>}
    </section>
  );
}
