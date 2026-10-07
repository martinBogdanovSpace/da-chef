"use client";

import { useMemo, useState } from "react";
import { Heart, Search, Timer, X } from "lucide-react";
import { Sheet } from "@/components/Sheet";
import { useT } from "@/lib/i18n/client";
import { QUICK_MINUTES } from "@/lib/mealRandom";
import { formatEuro, type RecipeCost } from "@/lib/prices/pricing";
import type { CategoryOption } from "@/lib/categories";

export type PlannerRecipe = {
  id: string;
  title: string;
  favorite: boolean;
  totalTime: number;
  categoryIds: string[];
  ingredientNames: string[];
  lastCookedAt: number | null;
};

type Props = {
  title: string;
  subtitle: string;
  recipes: PlannerRecipe[];
  categories: CategoryOption[];
  costs: Record<string, RecipeCost | null>;
  // Recipes already in this week's plan: listed last and dimmed, to keep the week varied.
  plannedIds: Set<string>;
  initialCategoryId: string | null;
  onPick: (recipeId: string) => void;
  onClose: () => void;
};

function chipClass(active: boolean) {
  return `shrink-0 rounded-full border px-3 py-1 text-sm font-semibold transition ${
    active ? "border-forest bg-forest text-cream" : "border-line-strong bg-surface text-ink-soft hover:bg-cream-200"
  }`;
}

function toggleClass(active: boolean) {
  return `flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
    active
      ? "border-terracotta bg-terracotta-50 text-terracotta-dark"
      : "border-line bg-surface text-muted hover:bg-cream-200"
  }`;
}

// Choosing a recipe for a meal: search by name or ingredient, filter by category, favourites or
// quick dishes. Favourites come first, then what hasn't been cooked for longest.
export function RecipePicker({
  title,
  subtitle,
  recipes,
  categories,
  costs,
  plannedIds,
  initialCategoryId,
  onPick,
  onClose,
}: Props) {
  const t = useT();
  const locale = t.meta.intlLocale;
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [quickOnly, setQuickOnly] = useState(false);

  const searchText = useMemo(
    () => new Map(recipes.map((r) => [r.id, [r.title, ...r.ingredientNames].join("\n").toLocaleLowerCase()])),
    [recipes]
  );

  const shown = useMemo(() => {
    const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return recipes
      .filter((r) => {
        if (categoryId && !r.categoryIds.includes(categoryId)) return false;
        if (favoritesOnly && !r.favorite) return false;
        if (quickOnly && !(r.totalTime > 0 && r.totalTime <= QUICK_MINUTES)) return false;
        const text = searchText.get(r.id)!;
        return words.every((word) => text.includes(word));
      })
      .sort(
        (a, b) =>
          Number(plannedIds.has(a.id)) - Number(plannedIds.has(b.id)) ||
          Number(b.favorite) - Number(a.favorite) ||
          (a.lastCookedAt ?? 0) - (b.lastCookedAt ?? 0) ||
          a.title.localeCompare(b.title, locale)
      );
  }, [recipes, query, categoryId, favoritesOnly, quickOnly, plannedIds, searchText, locale]);

  const filtered = query.trim() !== "" || categoryId !== null || favoritesOnly || quickOnly;

  return (
    <Sheet title={title} subtitle={subtitle} onClose={onClose} fixedHeight>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.recipes.searchPlaceholder}
          aria-label={t.recipes.searchPlaceholder}
          className="w-full rounded-xl border border-line-strong bg-surface py-2.5 pl-9 pr-9 text-base text-ink placeholder:text-faint focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label={t.recipes.clearSearch}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-subtle hover:bg-cream-200"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {categories.length > 0 && (
        <div className="-mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
          <button type="button" onClick={() => setCategoryId(null)} className={chipClass(categoryId === null)}>
            {t.recipes.allCategories}
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryId(categoryId === c.id ? null : c.id)}
              className={chipClass(categoryId === c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      <div className="mt-2 flex gap-1.5">
        <button type="button" onClick={() => setFavoritesOnly(!favoritesOnly)} className={toggleClass(favoritesOnly)}>
          <Heart className="h-3.5 w-3.5" />
          {t.recipes.favorites}
        </button>
        <button type="button" onClick={() => setQuickOnly(!quickOnly)} className={toggleClass(quickOnly)}>
          <Timer className="h-3.5 w-3.5" />
          {t.recipes.quick}
        </button>
      </div>

      {shown.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-sm text-muted">{t.recipes.noMatches}</p>
          {filtered && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCategoryId(null);
                setFavoritesOnly(false);
                setQuickOnly(false);
              }}
              className="mt-2 text-sm font-semibold text-forest hover:underline"
            >
              {t.recipes.clearFilters}
            </button>
          )}
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line">
          {shown.map((recipe) => {
            const cost = costs[recipe.id];
            const planned = plannedIds.has(recipe.id);
            const meta = [
              recipe.totalTime > 0 && t.recipes.totalTime(recipe.totalTime),
              cost && t.recipes.costPerServingShort(formatEuro(cost.perServing, locale)),
              planned && t.planner.inPlan,
            ].filter(Boolean);
            return (
              <li key={recipe.id}>
                <button
                  type="button"
                  onClick={() => onPick(recipe.id)}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-cream ${planned ? "opacity-60" : ""}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium text-ink">{recipe.title}</span>
                    {meta.length > 0 && <span className="block text-xs text-subtle">{meta.join(" · ")}</span>}
                  </span>
                  {recipe.favorite && <Heart className="h-4 w-4 shrink-0 fill-terracotta text-terracotta" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
