import Link from "next/link";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import {
  addDays,
  formatWeekRange,
  parseWeekStartParam,
  weekStartParam,
} from "@/lib/week";
import { PlannerBoard } from "@/components/PlannerBoard";
import { getCategories } from "@/lib/categories";
import { recipeCosts } from "@/lib/prices/recipeCost";
import { scheduleMatching } from "@/lib/prices/matchQueue";

export default async function PlannerPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const { week } = await searchParams;
  const { householdId } = await requireUser();
  const t = await getDictionary();
  const locale = t.meta.intlLocale;

  const weekStart = parseWeekStartParam(week);
  const weekStartIso = weekStartParam(weekStart);
  const prevWeek = weekStartParam(addDays(weekStart, -7));
  const nextWeek = weekStartParam(addDays(weekStart, 7));

  const [recipes, mealPlans, templates, categories, doneDays] = await Promise.all([
    prisma.recipe.findMany({
      where: { householdId },
      orderBy: { title: "asc" },
      select: {
        id: true,
        title: true,
        favorite: true,
        prepTime: true,
        cookTime: true,
        lastCookedAt: true,
        categories: { select: { id: true } },
        ingredients: { select: { name: true } },
      },
    }),
    prisma.mealPlan.findMany({
      where: { householdId, weekStartDate: weekStart },
      orderBy: [{ dayOfWeek: "asc" }, { slot: "asc" }, { position: "asc" }],
      select: { id: true, dayOfWeek: true, slot: true, recipeId: true, isLeftover: true },
    }),
    prisma.weekTemplate.findMany({
      where: { householdId },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, entries: true },
    }),
    getCategories(householdId),
    prisma.doneDay.findMany({ where: { householdId, weekStartDate: weekStart }, select: { dayOfWeek: true } }),
  ]);

  // Cost of every recipe that can be planned, so moving meals around updates the totals at once.
  const { costs: costMap, unmatched } = await recipeCosts(
    householdId,
    recipes.map((r) => r.id)
  );
  scheduleMatching(householdId, unmatched);
  const costs = Object.fromEntries(costMap);

  // "пн 12": the planner shows a short weekday over the day of the month.
  const days = t.planner.days.map((name, dayOfWeek) => {
    const date = addDays(weekStart, dayOfWeek);
    return {
      dayOfWeek,
      name,
      shortName: date.toLocaleDateString(locale, { weekday: "short", timeZone: "UTC" }).replace(".", "").toLocaleUpperCase(locale),
      dayNumber: date.getUTCDate(),
    };
  });

  return (
    <div className="mx-auto max-w-lg px-5 pt-7 md:max-w-6xl md:px-10 md:pt-10">
      {recipes.length === 0 ? (
        <div className="flex flex-col items-center py-16 text-center">
          <h1 className="font-serif text-[34px] font-medium">{t.planner.title}</h1>
          <p className="mt-3 max-w-xs text-[15px] leading-relaxed text-subtle">{t.planner.needRecipe}</p>
          <Link
            href="/recipes/new"
            className="mt-6 flex h-[52px] items-center rounded-[14px] bg-ember px-6 text-base font-semibold text-cream hover:bg-ember-dark"
          >
            {t.planner.addRecipe}
          </Link>
        </div>
      ) : (
        <PlannerBoard
          key={weekStartIso}
          weekStartIso={weekStartIso}
          rangeLabel={formatWeekRange(weekStart, locale)}
          prevHref={`/planner?week=${prevWeek}`}
          nextHref={`/planner?week=${nextWeek}`}
          days={days}
          recipes={recipes.map((r) => ({
            id: r.id,
            title: r.title,
            favorite: r.favorite,
            totalTime: (r.prepTime ?? 0) + (r.cookTime ?? 0),
            categoryIds: r.categories.map((c) => c.id),
            ingredientNames: r.ingredients.map((i) => i.name),
            lastCookedAt: r.lastCookedAt?.getTime() ?? null,
          }))}
          costs={costs}
          categories={categories}
          templates={templates.map((tpl) => ({
            id: tpl.id,
            name: tpl.name,
            mealCount: Array.isArray(tpl.entries) ? tpl.entries.length : 0,
          }))}
          initialEntries={mealPlans}
          initialDoneDays={doneDays.map((d) => d.dayOfWeek)}
        />
      )}
    </div>
  );
}
