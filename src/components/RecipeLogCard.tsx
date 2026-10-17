"use client";

import { useOptimistic, useTransition } from "react";
import { Star } from "lucide-react";
import { setRating } from "@/app/(app)/recipes/actions";
import { useT } from "@/lib/i18n/client";

type Props = {
  id: string;
  rating: number | null;
  lastCookedLabel: string | null;
  cookedToday: boolean;
};

// Rating stars and when it was last cooked (from the planner's done days), under the description.
export function RecipeRating({ id, rating, lastCookedLabel, cookedToday }: Props) {
  const t = useT();
  const [, startTransition] = useTransition();
  const [optimisticRating, setOptimisticRating] = useOptimistic(rating);

  function rate(value: number) {
    // Tapping the current rating again clears it.
    const next = value === optimisticRating ? null : value;
    startTransition(async () => {
      setOptimisticRating(next);
      await setRating(id, next);
    });
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
      <div className="-ml-2 flex" role="group" aria-label={t.recipes.rating}>
        {[1, 2, 3, 4, 5].map((value) => {
          const filled = optimisticRating !== null && value <= optimisticRating;
          return (
            <button
              key={value}
              type="button"
              onClick={() => rate(value)}
              aria-label={t.recipes.rateLabel(value)}
              aria-pressed={optimisticRating === value}
              className="flex h-9 w-8 items-center justify-center active:scale-90"
            >
              <Star className={`h-[18px] w-[18px] ${filled ? "fill-chef text-chef" : "text-line-strong"}`} />
            </button>
          );
        })}
      </div>
      <span className="text-sm text-subtle">
        {cookedToday
          ? t.recipes.cookedToday
          : lastCookedLabel
            ? t.recipes.lastCooked(lastCookedLabel)
            : t.recipes.neverCooked}
      </span>
    </div>
  );
}
