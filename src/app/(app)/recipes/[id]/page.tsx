import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Clock, Globe, Pencil, Users } from "lucide-react";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { DeleteRecipeButton } from "@/components/DeleteRecipeButton";
import { DuplicateRecipeButton } from "@/components/DuplicateRecipeButton";
import { FavoriteButton } from "@/components/FavoriteButton";
import { RecipeLogCard } from "@/components/RecipeLogCard";
import { ScaledIngredients } from "@/components/ScaledIngredients";
import { describeLastCooked } from "@/lib/format";
import { getCategories } from "@/lib/categories";
import { recipeCosts } from "@/lib/prices/recipeCost";
import { scheduleMatching } from "@/lib/prices/matchQueue";
import { parseNutrition } from "@/lib/nutrition";
import { ShareRecipeButton } from "@/components/ShareRecipeButton";
import { NutritionCard } from "@/components/NutritionCard";
import { RecipeChat } from "@/components/RecipeChat";

export default async function RecipeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const t = await getDictionary();
  const recipe = await prisma.recipe.findUnique({
    where: { id },
    include: {
      ingredients: true,
      steps: { orderBy: { order: "asc" } },
      categories: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, name: true } },
    },
  });

  if (!recipe || recipe.householdId !== user.householdId) {
    notFound();
  }

  const lastCooked = describeLastCooked(recipe.lastCookedAt, t.meta.intlLocale);
  const [categories, { costs, unmatched }] = await Promise.all([
    getCategories(user.householdId),
    recipeCosts(user.householdId, [recipe.id]),
  ]);
  // Ingredients not matched to store products yet are matched in the background.
  scheduleMatching(user.householdId, unmatched);

  return (
    <div className="mx-auto max-w-lg px-4 pt-6">
      <div className="flex items-center justify-between">
        <Link
          href="/recipes"
          className="-ml-1 flex items-center gap-0.5 rounded-lg py-1 pr-2 text-sm font-medium text-muted hover:text-ink"
        >
          <ChevronLeft className="h-4 w-4" />
          {t.recipes.back}
        </Link>
        <div className="flex gap-1.5">
          <Link
            href={`/recipes/${recipe.id}/edit`}
            className="flex items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 py-1.5 text-sm font-medium text-ink-soft hover:bg-cream-200"
          >
            <Pencil className="h-4 w-4" />
            {t.recipes.edit}
          </Link>
          <ShareRecipeButton id={recipe.id} title={recipe.title} isPublic={recipe.isPublic} />
          <DuplicateRecipeButton id={recipe.id} />
          <DeleteRecipeButton id={recipe.id} />
        </div>
      </div>

      <header className="relative mt-4 overflow-hidden rounded-3xl bg-forest px-6 pb-6 pt-7 text-cream">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-6 -top-10 select-none font-serif text-[9rem] font-semibold leading-none text-cream/[0.07]"
        >
          {recipe.title.trim().charAt(0).toUpperCase()}
        </span>
        <div className="relative flex items-start justify-between gap-3">
          <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight">{recipe.title}</h1>
          <FavoriteButton id={recipe.id} favorite={recipe.favorite} />
        </div>
        {recipe.isPublic && (
          <span className="relative mt-2 inline-flex items-center gap-1 rounded-full bg-cream/12 px-2.5 py-0.5 text-xs font-medium text-cream/85">
            <Globe className="h-3.5 w-3.5" />
            {t.sharing.publicBadge}
          </span>
        )}
        {recipe.description && (
          <p className="relative mt-2 text-sm leading-relaxed text-cream/80">{recipe.description}</p>
        )}
        <div className="relative mt-5 flex flex-wrap gap-2 text-sm font-medium">
          <span className="flex items-center gap-1.5 rounded-full bg-cream/12 px-3 py-1">
            <Users className="h-4 w-4 text-cream/70" />
            {t.recipes.servings(recipe.servings)}
          </span>
          {recipe.prepTime != null && (
            <span className="flex items-center gap-1.5 rounded-full bg-cream/12 px-3 py-1">
              <Clock className="h-4 w-4 text-cream/70" />
              {t.recipes.prep(recipe.prepTime)}
            </span>
          )}
          {recipe.cookTime != null && (
            <span className="flex items-center gap-1.5 rounded-full bg-cream/12 px-3 py-1">
              <Clock className="h-4 w-4 text-cream/70" />
              {t.recipes.cook(recipe.cookTime)}
            </span>
          )}
        </div>
        {recipe.categories.length > 0 && (
          <ul className="relative mt-3 flex flex-wrap gap-1.5">
            {recipe.categories.map((category) => (
              <li key={category.id}>
                <Link
                  href={`/recipes?category=${category.id}`}
                  className="block rounded-full border border-cream/25 px-2.5 py-0.5 text-xs font-medium text-cream/85 hover:bg-cream/10"
                >
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </header>

      <RecipeLogCard
        id={recipe.id}
        rating={recipe.rating}
        lastCookedLabel={lastCooked.label}
        cookedToday={lastCooked.today}
      />

      <ScaledIngredients
        servings={recipe.servings}
        ingredients={recipe.ingredients.map(({ id, name, quantity, unit, note }) => ({ id, name, quantity, unit, note }))}
        cost={costs.get(recipe.id)}
      />

      <NutritionCard id={recipe.id} nutrition={parseNutrition(recipe.nutrition)} />

      <h2 className="mt-8 font-serif text-xl font-semibold text-ink">{t.recipes.steps}</h2>
      <ol className="mt-3 space-y-5 pb-16">
        {recipe.steps.map((step, index) => (
          <li key={step.id} className="flex gap-4">
            <span className="w-7 shrink-0 text-right font-serif text-2xl font-semibold leading-none text-terracotta">
              {index + 1}
            </span>
            <p className="pt-0.5 text-[15px] leading-relaxed text-ink-soft">{step.instruction}</p>
          </li>
        ))}
      </ol>

      <RecipeChat context={{ type: "recipe", recipeId: recipe.id }} categories={categories} />
    </div>
  );
}
