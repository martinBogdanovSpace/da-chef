import Link from "next/link";
import { BookOpen, Compass, Plus } from "lucide-react";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { getCategories } from "@/lib/categories";
import { recipeCosts } from "@/lib/prices/recipeCost";
import { scheduleMatching } from "@/lib/prices/matchQueue";
import { RecipeList, type RecipeListItem } from "@/components/RecipeList";
import { RecipeChat } from "@/components/RecipeChat";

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

  return (
    <div className="mx-auto max-w-lg px-4 pt-8">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">{t.recipes.title}</h1>
        <div className="flex items-center gap-2">
          <Link
            href="/explore"
            className="flex items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-cream-200"
          >
            <Compass className="h-4 w-4" />
            {t.sharing.explore}
          </Link>
          <Link
            href="/recipes/new"
            className="flex items-center gap-1.5 rounded-full bg-forest px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-forest-dark"
          >
            <Plus className="h-4 w-4" />
            {t.recipes.new}
          </Link>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="mt-16 flex flex-col items-center text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-forest-50 text-forest">
            <BookOpen className="h-7 w-7" />
          </span>
          <p className="mt-4 max-w-xs text-sm text-muted">{t.recipes.empty}</p>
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
