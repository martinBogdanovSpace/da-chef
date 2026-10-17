"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { formatQuantity } from "@/lib/format";

type Props = {
  servings: number;
  ingredients: { id: string; name: string; quantity: number; unit: string; note?: string | null }[];
};

const MAX_SERVINGS = 99;

export function ScaledIngredients({ servings: baseServings, ingredients }: Props) {
  const t = useT();
  const [servings, setServings] = useState(baseServings);
  const scaled = servings !== baseServings;
  const factor = servings / baseServings;

  return (
    <div className="pt-5 md:pt-0">
      <div className="flex items-center justify-between gap-3 md:mt-4">
        {scaled ? (
          <button
            type="button"
            onClick={() => setServings(baseServings)}
            className="h-11 text-sm font-medium text-ember hover:text-ember-dark"
          >
            {t.recipes.resetServings(baseServings)}
          </button>
        ) : (
          <span className="text-sm text-subtle">{t.recipes.ingredientCount(ingredients.length)}</span>
        )}
        <div className="flex h-11 items-center rounded-full border border-line-strong">
          <button
            type="button"
            onClick={() => setServings((n) => Math.max(1, n - 1))}
            disabled={servings <= 1}
            aria-label={t.recipes.fewerServings}
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-cream-200 disabled:opacity-30"
          >
            <Minus className="h-[18px] w-[18px]" />
          </button>
          <span
            aria-live="polite"
            className={`min-w-[5.25rem] text-center text-[15px] font-semibold tabular-nums ${scaled ? "text-ember" : ""}`}
          >
            {t.recipes.servings(servings)}
          </span>
          <button
            type="button"
            onClick={() => setServings((n) => Math.min(MAX_SERVINGS, n + 1))}
            disabled={servings >= MAX_SERVINGS}
            aria-label={t.recipes.moreServings}
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-cream-200 disabled:opacity-30"
          >
            <Plus className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>

      <ul className="mt-3.5">
        {ingredients.map((ingredient) => (
          <li
            key={ingredient.id}
            className="grid grid-cols-[84px_minmax(0,1fr)] items-baseline gap-3 border-t border-line py-3"
          >
            <span className="text-right text-base font-semibold tabular-nums text-ember">
              {ingredient.quantity > 0 &&
                `${formatQuantity(ingredient.quantity * factor, t.meta.intlLocale, !scaled)} ${ingredient.unit}`}
            </span>
            <span className="text-[17px] leading-snug">
              {ingredient.name}
              {ingredient.note && (
                <span className="font-serif text-[15px] italic text-subtle"> {ingredient.note}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
