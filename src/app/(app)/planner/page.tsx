import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import {
  addDays,
  formatDayDate,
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

  const days = t.planner.days.map((name, dayOfWeek) => ({
    dayOfWeek,
    name,
    dateLabel: formatDayDate(weekStart, dayOfWeek, locale),
  }));

  return (
    <div className="mx-auto max-w-lg px-4 pt-8">
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">{t.planner.title}</h1>

      <div className="mt-3 flex items-center justify-between rounded-xl border border-line bg-surface p-1 shadow-sm">
        <Link
          href={`/planner?week=${prevWeek}`}
          aria-label={t.planner.prevWeek}
          className="rounded-lg p-2 text-muted hover:bg-cream-200"
        >
          <ChevronLeft className="h-5 w-5" />
        </Link>
        <p className="text-sm font-semibold text-ink-soft">{formatWeekRange(weekStart, locale)}</p>
        <Link
          href={`/planner?week=${nextWeek}`}
          aria-label={t.planner.nextWeek}
          className="rounded-lg p-2 text-muted hover:bg-cream-200"
        >
          <ChevronRight className="h-5 w-5" />
        </Link>
      </div>

      {recipes.length === 0 ? (
        <div className="mt-10 text-center">
          <p className="text-sm text-muted">{t.planner.needRecipe}</p>
          <Link
            href="/recipes/new"
            className="mt-4 inline-block rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white hover:bg-forest-dark"
          >
            {t.planner.addRecipe}
          </Link>
        </div>
      ) : (
        <PlannerBoard
          key={weekStartIso}
          weekStartIso={weekStartIso}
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
