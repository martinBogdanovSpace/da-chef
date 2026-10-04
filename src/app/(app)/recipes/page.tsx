import Link from "next/link";
import { BookOpen, Clock, Plus, Users } from "lucide-react";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";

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

export default async function RecipesPage() {
  const user = await requireUser();
  const t = await getDictionary();
  const recipes = await prisma.recipe.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { ingredients: true, steps: true } } },
  });

  return (
    <div className="mx-auto max-w-lg px-4 pt-8">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">{t.recipes.title}</h1>
        <Link
          href="/recipes/new"
          className="flex items-center gap-1.5 rounded-full bg-forest px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-forest-dark"
        >
          <Plus className="h-4 w-4" />
          {t.recipes.new}
        </Link>
      </div>

      {recipes.length === 0 ? (
        <div className="mt-16 flex flex-col items-center text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-forest-50 text-forest">
            <BookOpen className="h-7 w-7" />
          </span>
          <p className="mt-4 max-w-xs text-sm text-muted">{t.recipes.empty}</p>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {recipes.map((recipe) => {
            const totalTime = (recipe.prepTime ?? 0) + (recipe.cookTime ?? 0);
            return (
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
                    <p className="truncate font-serif text-lg font-semibold leading-snug text-ink">
                      {recipe.title}
                    </p>
                    {recipe.description && (
                      <p className="mt-0.5 line-clamp-1 text-sm text-muted">{recipe.description}</p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-subtle">
                      <span className="flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {t.recipes.servings(recipe.servings)}
                      </span>
                      {totalTime > 0 && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {t.recipes.totalTime(totalTime)}
                        </span>
                      )}
                      <span>{t.recipes.counts(recipe._count.ingredients, recipe._count.steps)}</span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
