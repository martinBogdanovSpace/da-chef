"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Heart, Search, SlidersHorizontal, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { formatEuro } from "@/lib/prices/pricing";
import type { CategoryOption } from "@/lib/categories";
import { Plate } from "@/components/Plate";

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

// Everything a search can match, lowercased once per recipe.
function searchText(recipe: RecipeListItem) {
  return [recipe.title, recipe.description ?? "", ...recipe.ingredientNames].join("\n").toLocaleLowerCase();
}

function tabClass(active: boolean) {
  return `-mb-px h-11 shrink-0 whitespace-nowrap border-b-2 text-[15px] transition ${
    active ? "border-ember font-semibold text-ember" : "border-transparent text-ink-soft hover:text-ink"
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

  const categoryName = (recipe: RecipeListItem) =>
    categories.find((c) => recipe.categoryIds.includes(c.id))?.name ?? null;
  const favorites = recipes.filter((r) => r.favorite);

  function meta(recipe: RecipeListItem) {
    return [
      categoryName(recipe),
      recipe.totalTime > 0 ? t.recipes.totalTime(recipe.totalTime) : null,
      recipe.costPerServing !== null
        ? t.recipes.costPerServingShort(formatEuro(recipe.costPerServing, t.meta.intlLocale))
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
  }

  return (
    <>
      <div className="relative mt-6">
        <Search
          className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-faint"
          strokeWidth={1.75}
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.recipes.searchPlaceholder}
          aria-label={t.recipes.searchPlaceholder}
          className="h-[50px] w-full rounded-[14px] border border-line-strong bg-surface pl-12 pr-12 text-base text-ink placeholder:text-faint focus:border-ember focus:outline-none focus:ring-2 focus:ring-ember/15 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label={t.recipes.clearSearch}
            className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-subtle hover:bg-cream-200 hover:text-ink"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>

      <nav
        aria-label={t.recipes.filtersLabel}
        className="-mx-5 mt-4 flex gap-5 overflow-x-auto border-b border-line px-5 [scrollbar-width:none] md:mx-0 md:px-0"
      >
        <button type="button" onClick={clearFilters} aria-pressed={!filtering} className={tabClass(!filtering)}>
          {t.recipes.allCategories}
        </button>
        <button
          type="button"
          onClick={() => setFavoritesOnly((v) => !v)}
          aria-pressed={favoritesOnly}
          className={tabClass(favoritesOnly)}
        >
          {t.recipes.favorites}
        </button>
        <button
          type="button"
          onClick={() => setQuickOnly((v) => !v)}
          aria-pressed={quickOnly}
          className={tabClass(quickOnly)}
        >
          {t.recipes.quick}
        </button>
        {usedCategories.map((category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => setCategoryId(categoryId === category.id ? null : category.id)}
            aria-pressed={categoryId === category.id}
            className={tabClass(categoryId === category.id)}
          >
            {category.name}
          </button>
        ))}
      </nav>

      {!filtering && favorites.length > 0 && (
        <section className="mt-7">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-[23px] font-medium">{t.recipes.favorites}</h2>
            <span className="text-sm text-subtle">{favorites.length}</span>
          </div>
          <ul className="-mx-5 mt-4 flex gap-[18px] overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:mx-0 md:px-0">
            {favorites.map((recipe) => (
              <li key={recipe.id} className="w-[132px] shrink-0">
                <Link href={`/recipes/${recipe.id}`} className="group flex flex-col gap-2.5">
                  <Plate id={recipe.id} title={recipe.title} size="lg" />
                  <span className="font-serif text-[17px] font-medium leading-tight group-hover:text-ember">
                    {recipe.title}
                  </span>
                  <span className="-mt-1 text-[13px] text-subtle">{meta(recipe)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-[23px] font-medium">
            {filtering ? t.recipes.results(visible.length) : t.recipes.allRecipes}
          </h2>
          <label className="flex h-11 shrink-0 items-center gap-1.5 text-sm text-ink-soft">
            <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />
            <span className="sr-only">{t.recipes.sortLabel}</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="cursor-pointer appearance-none bg-transparent pr-1 font-medium [field-sizing:content] focus:outline-none"
            >
              {(Object.keys(t.recipes.sortOptions) as Sort[]).map((key) => (
                <option key={key} value={key}>
                  {t.recipes.sortOptions[key]}
                </option>
              ))}
            </select>
          </label>
        </div>

        {visible.length === 0 ? (
          <div className="flex flex-col items-center py-14 text-center">
            <span
              aria-hidden="true"
              className="h-[120px] w-[120px] rounded-full bg-[#fffbf5] shadow-[inset_0_0_0_10px_#f3e6d3,inset_0_0_0_11px_#e3d5c6]"
            />
            <h3 className="mt-6 font-serif text-2xl font-medium">
              {query.trim() ? t.recipes.noMatchesFor(query.trim()) : t.recipes.noMatches}
            </h3>
            <p className="mt-2 max-w-xs text-[15px] leading-relaxed text-subtle">{t.recipes.noMatchesHint}</p>
            {filtering && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-5 h-[46px] rounded-[14px] border border-line-strong px-5 text-[15px] font-medium hover:bg-cream-200"
              >
                {t.recipes.clearFilters}
              </button>
            )}
          </div>
        ) : (
          <ul className="md:grid md:grid-cols-2 md:gap-x-10">
            {visible.map((recipe) => (
              <li key={recipe.id} className="border-t border-line">
                <Link href={`/recipes/${recipe.id}`} className="group flex items-center gap-3.5 py-3">
                  <Plate id={recipe.id} title={recipe.title} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="font-serif text-[19px] font-medium leading-snug group-hover:text-ember">
                      {recipe.title}
                    </span>
                    <span className="text-[13px] text-subtle">{meta(recipe)}</span>
                  </span>
                  {recipe.favorite && (
                    <Heart className="h-[18px] w-[18px] shrink-0 fill-chef text-chef" aria-label={t.recipes.favorites} />
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
