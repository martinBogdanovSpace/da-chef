"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { formatQuantity } from "@/lib/format";

type Props = {
  servings: number;
  ingredients: { id: string; name: string; quantity: number; unit: string }[];
};

const MAX_SERVINGS = 99;

export function ScaledIngredients({ servings: baseServings, ingredients }: Props) {
  const t = useT();
  const [servings, setServings] = useState(baseServings);
  const scaled = servings !== baseServings;
  const factor = servings / baseServings;

  return (
    <section className="mt-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-serif text-xl font-semibold text-ink">{t.recipes.ingredients}</h2>
        <div className="flex items-center rounded-full border border-line-strong bg-surface">
          <button
            type="button"
            onClick={() => setServings((n) => Math.max(1, n - 1))}
            disabled={servings <= 1}
            aria-label={t.recipes.fewerServings}
            className="rounded-full p-2 text-ink-soft hover:bg-cream-200 disabled:opacity-30"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span
            aria-live="polite"
            className={`min-w-[5.5rem] text-center text-sm font-semibold tabular-nums ${
              scaled ? "text-terracotta-dark" : "text-ink-soft"
            }`}
          >
            {t.recipes.servings(servings)}
          </span>
          <button
            type="button"
            onClick={() => setServings((n) => Math.min(MAX_SERVINGS, n + 1))}
            disabled={servings >= MAX_SERVINGS}
            aria-label={t.recipes.moreServings}
            className="rounded-full p-2 text-ink-soft hover:bg-cream-200 disabled:opacity-30"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>
      {scaled && (
        <div className="mt-1 text-right">
          <button
            type="button"
            onClick={() => setServings(baseServings)}
            className="text-xs font-semibold text-forest hover:underline"
          >
            {t.recipes.resetServings(baseServings)}
          </button>
        </div>
      )}

      <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {ingredients.map((ingredient) => (
          <li key={ingredient.id} className="flex items-baseline justify-between gap-4 px-4 py-3 text-[15px]">
            <span className="text-ink">{ingredient.name}</span>
            {ingredient.quantity > 0 && (
              <span className="shrink-0 font-medium tabular-nums text-terracotta-dark">
                {formatQuantity(ingredient.quantity * factor, t.meta.intlLocale, !scaled)} {ingredient.unit}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
