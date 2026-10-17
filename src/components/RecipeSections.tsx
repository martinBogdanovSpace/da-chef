"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

// Ingredients and method: two tabs on a phone, side by side from tablets up (both stay rendered).
export function RecipeSections({
  ingredients,
  method,
  ingredientCount,
}: {
  ingredients: React.ReactNode;
  method: React.ReactNode;
  ingredientCount: number;
}) {
  const t = useT();
  const [tab, setTab] = useState<"ingredients" | "method">("ingredients");

  const tabClass = (active: boolean) =>
    `h-[46px] rounded-xl font-serif text-lg font-medium transition ${
      active ? "bg-surface text-ink shadow-[0_1px_3px_rgba(71,14,2,0.10)]" : "text-subtle hover:text-ink"
    }`;

  return (
    <div className="mt-8">
      <div
        role="tablist"
        aria-label={t.recipes.sections}
        className="grid grid-cols-2 rounded-2xl bg-cream-300 p-1 md:hidden"
      >
        <button
          type="button"
          role="tab"
          id="tab-ingredients"
          aria-controls="panel-ingredients"
          aria-selected={tab === "ingredients"}
          onClick={() => setTab("ingredients")}
          className={tabClass(tab === "ingredients")}
        >
          {t.recipes.ingredients}
        </button>
        <button
          type="button"
          role="tab"
          id="tab-method"
          aria-controls="panel-method"
          aria-selected={tab === "method"}
          onClick={() => setTab("method")}
          className={tabClass(tab === "method")}
        >
          {t.recipes.method}
        </button>
      </div>

      <div className="md:flex md:items-start md:gap-16">
        <section
          id="panel-ingredients"
          role="tabpanel"
          aria-labelledby="tab-ingredients"
          className={`md:block md:w-[380px] md:shrink-0 ${tab === "ingredients" ? "" : "hidden"}`}
        >
          <h2 className="hidden font-serif text-[30px] font-medium md:block">{t.recipes.ingredients}</h2>
          <span className="sr-only">{ingredientCount}</span>
          {ingredients}
        </section>
        <section
          id="panel-method"
          role="tabpanel"
          aria-labelledby="tab-method"
          className={`min-w-0 md:block md:max-w-[660px] md:flex-1 ${tab === "method" ? "" : "hidden"}`}
        >
          <h2 className="hidden font-serif text-[30px] font-medium md:block">{t.recipes.method}</h2>
          {method}
        </section>
      </div>
    </div>
  );
}
