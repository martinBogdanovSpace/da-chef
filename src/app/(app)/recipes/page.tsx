import Link from "next/link";
import { Compass, Plus } from "lucide-react";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { getCategories } from "@/lib/categories";
import { recipeCosts } from "@/lib/prices/recipeCost";
import { scheduleMatching } from "@/lib/prices/matchQueue";
import { RecipeList, type RecipeListItem } from "@/components/RecipeList";
import { RecipeChat } from "@/components/RecipeChat";
import { Logo, LogoMark } from "@/components/Logo";

export default async function RecipesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string | string[] }>;
}) {
  const user = await requireUser();
  const t = await getDictionary();
  const { category } = await searchParams;
  const initialCategory = typeof category === "string" ? category : null;
  const [recipes, categories] = await Promise.all([
    prisma.recipe.findMany({
      where: { householdId: user.householdId },
      orderBy: { createdAt: "desc" },
      include: {
        ingredients: { select: { name: true } },
        categories: { select: { id: true } },
        _count: { select: { steps: true } },
      },
    }),
    getCategories(user.householdId),
  ]);

  const { costs, unmatched } = await recipeCosts(
    user.householdId,
    recipes.map((r) => r.id)
  );
  scheduleMatching(user.householdId, unmatched);

  const items: RecipeListItem[] = recipes.map((recipe) => ({
    id: recipe.id,
    title: recipe.title,
    description: recipe.description,
    servings: recipe.servings,
    totalTime: (recipe.prepTime ?? 0) + (recipe.cookTime ?? 0),
    ingredientNames: recipe.ingredients.map((i) => i.name),
    stepCount: recipe._count.steps,
    categoryIds: recipe.categories.map((c) => c.id),
    favorite: recipe.favorite,
    rating: recipe.rating,
    createdAt: recipe.createdAt.getTime(),
    lastCookedAt: recipe.lastCookedAt?.getTime() ?? null,
    costPerServing: costs.get(recipe.id)?.perServing ?? null,
  }));
  const favoriteCount = items.filter((r) => r.favorite).length;

  return (
    <div className="mx-auto max-w-lg px-5 pt-5 md:max-w-5xl md:px-10 md:pt-10">
      <header className="flex items-center justify-between md:hidden">
        <Logo />
        <div className="flex items-center">
          <Link
            href="/explore"
            aria-label={t.sharing.explore}
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink-soft hover:bg-cream-200"
          >
            <Compass className="h-5 w-5" strokeWidth={1.75} />
          </Link>
          <Link
            href="/recipes/new"
            className="-mr-1 flex h-11 items-center gap-1.5 px-1 text-[15px] font-semibold text-ember hover:text-ember-dark"
          >
            <Plus className="h-[18px] w-[18px]" strokeWidth={2.25} />
            {t.recipes.newRecipe}
          </Link>
        </div>
      </header>

      <div className="mt-7 flex items-end justify-between gap-4 md:mt-0">
        <div>
          <h1 className="font-serif text-[42px] font-medium leading-none tracking-tight">{t.recipes.title}</h1>
          {items.length > 0 && (
            <p className="mt-2.5 text-[15px] text-subtle">{t.recipes.summary(items.length, favoriteCount)}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/explore"
            className="hidden h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-soft hover:bg-cream-200 md:flex"
          >
            <Compass className="h-4 w-4" />
            {t.sharing.explore}
          </Link>
          <Link
            href="/recipes/new"
            className="hidden h-11 items-center gap-1.5 rounded-[14px] bg-ember px-4 text-sm font-semibold text-cream hover:bg-ember-dark md:flex"
          >
            <Plus className="h-4 w-4" strokeWidth={2.25} />
            {t.recipes.newRecipe}
          </Link>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center py-16 text-center">
          <span className="flex h-[150px] w-[150px] items-center justify-center rounded-full bg-ember-50 shadow-[inset_0_0_0_12px_#fffbf5,inset_0_0_0_13px_#e3d5c6]">
            <LogoMark size={70} />
          </span>
          <h2 className="mt-6 font-serif text-[26px] font-medium">{t.recipes.emptyTitle}</h2>
          <p className="mt-2.5 max-w-xs text-[15px] leading-relaxed text-subtle">{t.recipes.empty}</p>
          <Link
            href="/recipes/new"
            className="mt-6 flex h-[54px] w-full max-w-xs items-center justify-center rounded-[14px] bg-ember text-base font-semibold text-cream hover:bg-ember-dark"
          >
            {t.recipes.newRecipe}
          </Link>
          <Link
            href="/explore"
            className="mt-2.5 flex h-[50px] w-full max-w-xs items-center justify-center rounded-[14px] border border-line-strong text-[15px] font-medium hover:bg-cream-200"
          >
            {t.recipes.browseShared}
          </Link>
        </div>
      ) : (
        // Keyed by the category so following a category link from a recipe resets the filters to it.
        <RecipeList
          key={initialCategory ?? ""}
          recipes={items}
          categories={categories}
          initialCategory={initialCategory}
        />
      )}

      {items.length > 0 && (
        <RecipeChat
          context={{ type: "library" }}
          categories={categories}
          recipes={items.map(({ id, title }) => ({ id, title }))}
        />
      )}
    </div>
  );
}
