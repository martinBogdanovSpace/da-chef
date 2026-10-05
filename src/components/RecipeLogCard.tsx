"use client";

import { useOptimistic, useTransition } from "react";
import { Check, ChefHat, Star } from "lucide-react";
import { markCooked, setRating } from "@/app/(app)/recipes/actions";
import { useT } from "@/lib/i18n/client";

type Props = {
  id: string;
  rating: number | null;
  lastCookedLabel: string | null;
  cookedToday: boolean;
};

// Rating stars plus the "cooked it today" log, shown under the recipe header.
export function RecipeLogCard({ id, rating, lastCookedLabel, cookedToday }: Props) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  const [optimisticRating, setOptimisticRating] = useOptimistic(rating);
  const [optimisticCooked, setOptimisticCooked] = useOptimistic(cookedToday);

  function rate(value: number) {
    // Tapping the current rating again clears it.
    const next = value === optimisticRating ? null : value;
    startTransition(async () => {
      setOptimisticRating(next);
      await setRating(id, next);
    });
  }

  function cooked() {
    startTransition(async () => {
      setOptimisticCooked(true);
      await markCooked(id);
    });
  }

  return (
    <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
      <div className="min-w-0">
        <div className="-ml-1 flex" role="group" aria-label={t.recipes.rating}>
          {[1, 2, 3, 4, 5].map((value) => {
            const filled = optimisticRating !== null && value <= optimisticRating;
            return (
              <button
                key={value}
                type="button"
                onClick={() => rate(value)}
                aria-label={t.recipes.rateLabel(value)}
                aria-pressed={optimisticRating === value}
                className="p-1 active:scale-90"
              >
                <Star
                  className={`h-5 w-5 ${filled ? "fill-terracotta text-terracotta" : "text-line-strong"}`}
                />
              </button>
            );
          })}
        </div>
        {!optimisticCooked && (
          <p className="mt-0.5 truncate text-xs font-medium text-subtle">
            {lastCookedLabel ? t.recipes.lastCooked(lastCookedLabel) : t.recipes.neverCooked}
          </p>
        )}
      </div>
      {optimisticCooked ? (
        <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-forest-50 px-3 py-2 text-sm font-semibold text-forest">
          <Check className="h-4 w-4" />
          {t.recipes.cookedToday}
        </span>
      ) : (
        <button
          type="button"
          onClick={cooked}
          disabled={pending}
          className="flex shrink-0 items-center gap-1.5 rounded-full bg-forest px-3 py-2 text-sm font-semibold text-cream hover:bg-forest-dark disabled:opacity-60"
        >
          <ChefHat className="h-4 w-4" />
          {t.recipes.markCooked}
        </button>
      )}
    </div>
  );
}
