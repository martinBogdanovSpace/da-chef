import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Globe, Pencil } from "lucide-react";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { DeleteRecipeButton } from "@/components/DeleteRecipeButton";
import { DuplicateRecipeButton } from "@/components/DuplicateRecipeButton";
import { FavoriteButton } from "@/components/FavoriteButton";
import { RecipeRating } from "@/components/RecipeLogCard";
import { AddToPlannerButton, type PlannerWeek } from "@/components/AddToPlannerButton";
import { addDays, getWeekStart, weekStartParam } from "@/lib/week";
import { ScaledIngredients } from "@/components/ScaledIngredients";
import { RecipeSections } from "@/components/RecipeSections";
import { describeLastCooked } from "@/lib/format";
import { getCategories } from "@/lib/categories";
import { recipeCosts } from "@/lib/prices/recipeCost";
import { scheduleMatching } from "@/lib/prices/matchQueue";
import { formatEuro } from "@/lib/prices/pricing";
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
  const cost = costs.get(recipe.id);

  // This week and next, for the "add to planner" sheet.
  const thisWeek = getWeekStart(new Date());
  const weekStarts = [thisWeek, addDays(thisWeek, 7)];
  const [plans, done] = await Promise.all([
    prisma.mealPlan.findMany({
      where: { householdId: user.householdId, weekStartDate: { in: weekStarts } },
      orderBy: [{ dayOfWeek: "asc" }, { slot: "asc" }, { position: "asc" }],
      select: { weekStartDate: true, dayOfWeek: true, slot: true, recipeId: true, recipe: { select: { title: true } } },
    }),
    prisma.doneDay.findMany({
      where: { householdId: user.householdId, weekStartDate: { in: weekStarts } },
      select: { weekStartDate: true, dayOfWeek: true },
    }),
  ]);
  const plannerWeeks: PlannerWeek[] = weekStarts.map((start) => ({
    weekStartIso: weekStartParam(start),
    days: t.planner.days.map((_, dayOfWeek) => {
      const date = addDays(start, dayOfWeek);
      return {
        dayOfWeek,
        shortName: date
          .toLocaleDateString(t.meta.intlLocale, { weekday: "short", timeZone: "UTC" })
          .replace(".", "")
          .toLocaleUpperCase(t.meta.intlLocale),
        dayNumber: date.getUTCDate(),
      };
    }),
    doneDays: done.filter((d) => d.weekStartDate.getTime() === start.getTime()).map((d) => d.dayOfWeek),
    entries: plans
      .filter((p) => p.weekStartDate.getTime() === start.getTime())
      .map((p) => ({ dayOfWeek: p.dayOfWeek, slot: p.slot, title: p.recipe.title, recipeId: p.recipeId })),
  }));
  const breakfastCategory = categories.find((c) => c.isBreakfast)?.id;
  const euro = (n: number) => formatEuro(n, t.meta.intlLocale);

  const stats = [
    recipe.prepTime != null && { label: t.recipes.prepLabel, value: t.recipes.totalTime(recipe.prepTime) },
    recipe.cookTime != null && { label: t.recipes.cookLabel, value: t.recipes.totalTime(recipe.cookTime) },
    cost
      ? { label: t.recipes.costLabel, value: t.recipes.costTotal(euro(cost.total)) }
      : { label: t.recipes.servingsLabel, value: String(recipe.servings) },
  ].filter((s): s is { label: string; value: string } => Boolean(s));

  return (
    <div className="mx-auto max-w-lg px-5 pt-2 md:max-w-[1120px] md:px-10 md:pt-8">
      <div className="-mx-2.5 flex items-center justify-between">
        <Link
          href="/recipes"
          aria-label={t.recipes.back}
          className="flex h-11 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-ink-soft hover:bg-cream-200"
        >
          <ArrowLeft className="h-6 w-6 md:h-[18px] md:w-[18px]" strokeWidth={1.75} />
          <span className="hidden md:inline">{t.recipes.allRecipes}</span>
        </Link>
        <div className="flex">
          <FavoriteButton id={recipe.id} favorite={recipe.favorite} />
          <Link
            href={`/recipes/${recipe.id}/edit`}
            aria-label={t.recipes.edit}
            title={t.recipes.edit}
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-cream-200"
          >
            <Pencil className="h-5 w-5" strokeWidth={1.75} />
          </Link>
          <ShareRecipeButton id={recipe.id} title={recipe.title} isPublic={recipe.isPublic} />
          <DuplicateRecipeButton id={recipe.id} />
          <DeleteRecipeButton id={recipe.id} title={recipe.title} />
        </div>
      </div>

      <header className="mt-4 md:mt-6 md:flex md:items-start md:gap-14">
        <div className="min-w-0 md:flex-1">
          {recipe.categories.length > 0 && (
            <ul className="flex flex-wrap gap-x-2 text-xs font-semibold uppercase tracking-[0.14em] text-ember">
              {recipe.categories.map((category, index) => (
                <li key={category.id} className="flex gap-2">
                  {index > 0 && <span aria-hidden="true">·</span>}
                  <Link href={`/recipes?category=${category.id}`} className="hover:underline">
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <h1 className="mt-2.5 font-serif text-5xl font-medium leading-[1.02] tracking-tight md:text-[64px]">
            {recipe.title}
          </h1>
          {recipe.isPublic && (
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-cream-200 px-2.5 py-1 text-xs font-medium text-ink-soft">
              <Globe className="h-3.5 w-3.5" />
              {t.sharing.publicBadge}
            </span>
          )}
          {recipe.description && (
            <p className="mt-3.5 max-w-[620px] font-serif text-lg italic leading-relaxed text-muted md:text-[21px]">
              {recipe.description}
            </p>
          )}
          <RecipeRating
            id={recipe.id}
            rating={recipe.rating}
            lastCookedLabel={lastCooked.label}
            cookedToday={lastCooked.today}
          />
        </div>
        <div className="mt-5 md:mt-8 md:w-72 md:shrink-0">
          <AddToPlannerButton
            recipeId={recipe.id}
            breakfast={recipe.categories.some((c) => c.id === breakfastCategory)}
            weeks={plannerWeeks}
          />
        </div>
      </header>

      <dl className="mt-6 grid grid-cols-3 border-y border-line-strong/70 py-4 md:mt-8">
        {stats.map((stat, index) => (
          <div key={stat.label} className={`flex flex-col gap-1 ${index > 0 ? "border-l border-line-strong/70 pl-4" : ""}`}>
            <dt className="text-xs tracking-wide text-subtle">{stat.label}</dt>
            <dd className="font-serif text-2xl font-medium">{stat.value}</dd>
          </div>
        ))}
      </dl>
      {cost && (
        <p className="mt-2.5 text-[13px] text-subtle">
          {t.recipes.costPerServing(euro(cost.perServing))} · {t.recipes.costHint}
          {cost.priced < cost.counted && ` ${t.recipes.costCoverage(cost.priced, cost.counted)}.`}
        </p>
      )}

      <RecipeSections
        ingredientCount={recipe.ingredients.length}
        ingredients={
          <ScaledIngredients
            servings={recipe.servings}
            ingredients={recipe.ingredients.map(({ id, name, quantity, unit, note }) => ({ id, name, quantity, unit, note }))}
          />
        }
        method={
          <ol className="mt-6 flex flex-col gap-[22px] md:mt-5">
            {recipe.steps.map((step, index) => (
              <li key={step.id} className="grid grid-cols-[38px_minmax(0,1fr)] gap-3 md:grid-cols-[48px_minmax(0,1fr)]">
                <span aria-hidden="true" className="font-serif text-[32px] font-medium leading-none text-chef md:text-[38px]">
                  {index + 1}
                </span>
                <p className="text-[17px] leading-relaxed md:text-lg">{step.instruction}</p>
              </li>
            ))}
          </ol>
        }
      />

      <div className="pb-16 md:max-w-[380px]">
        <NutritionCard id={recipe.id} nutrition={parseNutrition(recipe.nutrition)} />
      </div>

      <RecipeChat context={{ type: "recipe", recipeId: recipe.id }} categories={categories} />
    </div>
  );
}
