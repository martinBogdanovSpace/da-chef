"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Clock, Search, Users, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";

type ExploreRecipe = {
  id: string;
  title: string;
  description: string | null;
  totalTime: number;
  servings: number;
  ingredientNames: string[];
  categoryNames: string[];
  author: string | null;
  own: boolean;
};

export function ExploreList({ recipes }: { recipes: ExploreRecipe[] }) {
  const t = useT();
  const [query, setQuery] = useState("");

  const indexed = useMemo(
    () =>
      recipes.map((r) => ({
        recipe: r,
        text: [r.title, r.description ?? "", ...r.ingredientNames, ...r.categoryNames].join("\n").toLocaleLowerCase(),
      })),
    [recipes]
  );
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const visible = indexed.filter(({ text }) => words.every((w) => text.includes(w))).map(({ recipe }) => recipe);

  if (recipes.length === 0) {
    return <p className="mt-12 text-center text-sm text-muted">{t.sharing.exploreEmpty}</p>;
  }

  return (
    <>
      <div className="relative mt-5">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.sharing.exploreSearch}
          aria-label={t.sharing.exploreSearch}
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

      {visible.length === 0 ? (
        <p className="mt-12 text-center text-sm text-muted">{t.sharing.noMatches}</p>
      ) : (
        <ul className="mt-4 space-y-3 pb-4">
          {visible.map((recipe) => (
            <li key={recipe.id}>
              <Link
                href={`/r/${recipe.id}`}
                className="block rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_3px_rgba(60,45,25,0.06)] transition hover:border-line-strong active:scale-[0.99]"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 truncate font-serif text-lg font-semibold text-ink">{recipe.title}</p>
                  {recipe.own ? (
                    <span className="shrink-0 rounded-full bg-forest-50 px-2 py-0.5 text-[11px] font-semibold text-forest">
                      {t.sharing.yours}
                    </span>
                  ) : (
                    recipe.author && (
                      <span className="shrink-0 text-xs text-subtle">{t.sharing.by(recipe.author)}</span>
                    )
                  )}
                </div>
                {recipe.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{recipe.description}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-subtle">
                  <span className="flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {t.recipes.servings(recipe.servings)}
                  </span>
                  {recipe.totalTime > 0 && (
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {t.recipes.totalTime(recipe.totalTime)}
                    </span>
                  )}
                  {recipe.categoryNames.slice(0, 3).map((name) => (
                    <span key={name} className="rounded-full bg-cream-200 px-2 py-0.5 text-ink-soft">
                      {name}
                    </span>
                  ))}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
