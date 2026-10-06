"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Clock, Heart, Search, Star, Timer, Users, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { formatEuro } from "@/lib/prices/pricing";
import type { CategoryOption } from "@/lib/categories";

export type RecipeListItem = {
  id: string;
  title: string;
  description: string | null;
  servings: number;
  totalTime: number;
  ingredientNames: string[];
  stepCount: number;
  categoryIds: string[];
  favorite: boolean;
  rating: number | null;
  createdAt: number;
  lastCookedAt: number | null;
  costPerServing: number | null; // estimated, EUR
};

type Sort = "newest" | "alpha" | "rating" | "leastRecent";

const QUICK_MINUTES = 30;

const TILE_TONES = [
  "bg-forest text-cream",
  "bg-terracotta-100 text-terracotta-dark",
  "bg-forest-100 text-forest",
  "bg-cream-200 text-ink-soft",
];

function toneFor(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TILE_TONES[hash % TILE_TONES.length];
}

// Everything a search can match, lowercased once per recipe.
function searchText(recipe: RecipeListItem) {
  return [recipe.title, recipe.description ?? "", ...recipe.ingredientNames].join("\n").toLocaleLowerCase();
}

function categoryChipClass(active: boolean) {
  return `shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${
    active
      ? "border-forest bg-forest text-cream"
      : "border-line-strong bg-surface text-ink-soft hover:bg-cream-200"
  }`;
}

function toggleClass(active: boolean) {
  return `flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
    active
      ? "border-terracotta bg-terracotta-50 text-terracotta-dark"
      : "border-line bg-surface text-muted hover:bg-cream-200"
  }`;
}

type Props = {
  recipes: RecipeListItem[];
  categories: CategoryOption[];
  initialCategory: string | null;
};

export function RecipeList({ recipes, categories, initialCategory }: Props) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState(
    categories.some((c) => c.id === initialCategory) ? initialCategory : null
  );
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [quickOnly, setQuickOnly] = useState(false);
  const [sort, setSort] = useState<Sort>("newest");

  const indexed = useMemo(() => recipes.map((r) => ({ recipe: r, text: searchText(r) })), [recipes]);

  // Only categories that have recipes are worth filtering by.
  const usedCategories = useMemo(() => {
    const used = new Set(recipes.flatMap((r) => r.categoryIds));
    return categories.filter((c) => used.has(c.id));
  }, [recipes, categories]);

  const visible = useMemo(() => {
    const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const filtered = indexed
      .filter(({ recipe, text }) => {
        if (favoritesOnly && !recipe.favorite) return false;
        if (quickOnly && !(recipe.totalTime > 0 && recipe.totalTime <= QUICK_MINUTES)) return false;
        if (categoryId && !recipe.categoryIds.includes(categoryId)) return false;
        return words.every((word) => text.includes(word));
      })
      .map(({ recipe }) => recipe);

    const collator = new Intl.Collator(t.meta.intlLocale);
    switch (sort) {
      case "alpha":
        return filtered.sort((a, b) => collator.compare(a.title, b.title));
      case "rating":
        return filtered.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.createdAt - a.createdAt);
      case "leastRecent":
        // Never cooked counts as the longest ago.
        return filtered.sort((a, b) => (a.lastCookedAt ?? 0) - (b.lastCookedAt ?? 0));
      default:
        return filtered.sort((a, b) => b.createdAt - a.createdAt);
    }
  }, [indexed, query, categoryId, favoritesOnly, quickOnly, sort, t.meta.intlLocale]);

  const filtering = query.trim() !== "" || categoryId !== null || favoritesOnly || quickOnly;

  function clearFilters() {
    setQuery("");
    setCategoryId(null);
    setFavoritesOnly(false);
    setQuickOnly(false);
  }

  return (
    <>
      <div className="relative mt-5">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.recipes.searchPlaceholder}
          aria-label={t.recipes.searchPlaceholder}
          className="w-full rounded-full border border-line-strong bg-surface py-2.5 pl-10 pr-10 text-base text-ink placeholder:text-faint focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label={t.recipes.clearSearch}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-subtle hover:bg-cream-200 hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {usedCategories.length > 0 && (
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          <button
            type="button"
            onClick={() => setCategoryId(null)}
            aria-pressed={categoryId === null}
            className={categoryChipClass(categoryId === null)}
          >
            {t.recipes.allCategories}
          </button>
          {usedCategories.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setCategoryId(categoryId === category.id ? null : category.id)}
              aria-pressed={categoryId === category.id}
              className={categoryChipClass(categoryId === category.id)}
            >
              {category.name}
            </button>
          ))}
        </div>
      )}

      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFavoritesOnly((v) => !v)}
          aria-pressed={favoritesOnly}
          className={toggleClass(favoritesOnly)}
        >
          <Heart className={`h-3.5 w-3.5 ${favoritesOnly ? "fill-current" : ""}`} />
          {t.recipes.favorites}
        </button>
        <button
          type="button"
          onClick={() => setQuickOnly((v) => !v)}
          aria-pressed={quickOnly}
          className={toggleClass(quickOnly)}
        >
          <Timer className="h-3.5 w-3.5" />
          {t.recipes.quick}
        </button>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
          aria-label={t.recipes.sortLabel}
          className="ml-auto min-w-0 rounded-lg border border-line bg-surface px-2 py-1 text-xs font-semibold text-ink-soft focus:border-forest focus:outline-none"
        >
          {(Object.keys(t.recipes.sortOptions) as Sort[]).map((key) => (
            <option key={key} value={key}>
              {t.recipes.sortOptions[key]}
            </option>
          ))}
        </select>
      </div>

      {visible.length === 0 ? (
        <div className="mt-12 flex flex-col items-center text-center">
          <p className="max-w-xs text-sm text-muted">{t.recipes.noMatches}</p>
          {filtering && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-3 rounded-full border border-line-strong bg-surface px-4 py-2 text-sm font-semibold text-ink-soft hover:bg-cream-200"
            >
              {t.recipes.clearFilters}
            </button>
          )}
        </div>
      ) : (
        <ul className="mt-3 space-y-3 pb-4">
          {visible.map((recipe) => (
            <li key={recipe.id}>
              <Link
                href={`/recipes/${recipe.id}`}
                className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-3 pr-4 shadow-[0_1px_3px_rgba(60,45,25,0.06)] transition hover:border-line-strong active:scale-[0.99]"
              >
                <span
                  className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-xl font-serif text-3xl font-semibold ${toneFor(recipe.id)}`}
                >
                  {recipe.title.trim().charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-serif text-lg font-semibold leading-snug text-ink">
                    <span className="truncate">{recipe.title}</span>
                    {recipe.favorite && (
                      <Heart
                        className="h-4 w-4 shrink-0 fill-terracotta text-terracotta"
                        aria-label={t.recipes.favorites}
                      />
                    )}
                  </p>
                  {recipe.description && (
                    <p className="mt-0.5 line-clamp-1 text-sm text-muted">{recipe.description}</p>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-subtle">
                    {recipe.rating !== null && (
                      <span className="flex items-center gap-1 text-terracotta-dark">
                        <Star className="h-3.5 w-3.5 fill-current" />
                        {recipe.rating}
                      </span>
                    )}
                    <span className="flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {t.recipes.servings(recipe.servings)}
                    </span>
                    {recipe.costPerServing !== null && (
                      <span className="text-forest">
                        {t.recipes.costPerServingShort(formatEuro(recipe.costPerServing, t.meta.intlLocale))}
                      </span>
                    )}
                    {recipe.totalTime > 0 && (
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {t.recipes.totalTime(recipe.totalTime)}
                      </span>
                    )}
                    <span>{t.recipes.counts(recipe.ingredientNames.length, recipe.stepCount)}</span>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
