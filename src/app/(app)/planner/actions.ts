"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { addDays, getWeekStart } from "@/lib/week";
import { SLOTS, chooseRecipes, parseRandomOptions } from "@/lib/mealRandom";
import { completeJson, isLlmConfigured } from "@/lib/llm";
import { isRateLimited } from "@/lib/rateLimit";

export type PlannedEntry = {
  id: string;
  dayOfWeek: number;
  slot: number;
  recipeId: string;
  isLeftover: boolean;
};

type PlanRow = Omit<PlannedEntry, "id">;

// unfilled counts the meals no recipe could be found for under the chosen filters.
export type RandomResult = { entries: PlannedEntry[]; unfilled: number };

const entrySelect = { id: true, dayOfWeek: true, slot: true, recipeId: true, isLeftover: true } as const;
const MAX_TEMPLATE_NAME = 60;

async function requireHouseholdId() {
  return (await requireMember()).householdId;
}

async function requireOwnEntry(id: string) {
  const householdId = await requireHouseholdId();
  const entry = await prisma.mealPlan.findUnique({ where: { id } });
  if (!entry || entry.householdId !== householdId) throw new Error("Entry not found");
  return entry;
}

function weekStartOf(weekStartIso: string) {
  return getWeekStart(new Date(weekStartIso));
}

function assertCell(dayOfWeek: number, slot: number) {
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) throw new Error("Invalid day");
  if (!SLOTS.includes(slot as (typeof SLOTS)[number])) throw new Error("Invalid slot");
}

// Days of the week marked as done: they're locked, and left out of the shopping list.
async function doneDays(householdId: string, weekStartDate: Date): Promise<Set<number>> {
  const rows = await prisma.doneDay.findMany({ where: { householdId, weekStartDate }, select: { dayOfWeek: true } });
  return new Set(rows.map((r) => r.dayOfWeek));
}

async function assertDayOpen(householdId: string, weekStartDate: Date, dayOfWeek: number) {
  if ((await doneDays(householdId, weekStartDate)).has(dayOfWeek)) throw new Error("This day is done");
}

// Marks a day as done (or opens it again).
export async function setDayDone(weekStartIso: string, dayOfWeek: number, done: boolean) {
  const householdId = await requireHouseholdId();
  assertCell(dayOfWeek, 0);
  const weekStartDate = weekStartOf(weekStartIso);
  const id = { householdId_weekStartDate_dayOfWeek: { householdId, weekStartDate, dayOfWeek } };
  if (done) {
    await prisma.doneDay.upsert({ where: id, create: { householdId, weekStartDate, dayOfWeek }, update: {} });
  } else {
    await prisma.doneDay.deleteMany({ where: { householdId, weekStartDate, dayOfWeek } });
  }
  await syncLastCooked(householdId, weekStartDate, dayOfWeek, done);
  revalidatePath("/planner");
  revalidatePath("/shopping-list");
  revalidatePath("/recipes", "layout");
}

// A done day's meals were cooked that day, so that becomes their "last cooked" date (leftovers
// were cooked earlier and don't count). Reopening the day goes back to each recipe's latest
// other done day, or to no date if that day was the only one.
async function syncLastCooked(householdId: string, weekStartDate: Date, dayOfWeek: number, done: boolean) {
  const day = addDays(weekStartDate, dayOfWeek);
  const planned = await prisma.mealPlan.findMany({
    where: { householdId, weekStartDate, dayOfWeek, isLeftover: false },
    select: { recipeId: true },
  });
  const recipeIds = [...new Set(planned.map((e) => e.recipeId))];
  if (recipeIds.length === 0) return;

  if (done) {
    await prisma.recipe.updateMany({
      where: { id: { in: recipeIds }, householdId, OR: [{ lastCookedAt: null }, { lastCookedAt: { lt: day } }] },
      data: { lastCookedAt: day },
    });
    return;
  }

  const [plans, doneDays, recipes] = await Promise.all([
    prisma.mealPlan.findMany({
      where: { householdId, recipeId: { in: recipeIds }, isLeftover: false },
      select: { recipeId: true, weekStartDate: true, dayOfWeek: true },
    }),
    prisma.doneDay.findMany({ where: { householdId }, select: { weekStartDate: true, dayOfWeek: true } }),
    prisma.recipe.findMany({ where: { id: { in: recipeIds }, householdId }, select: { id: true, lastCookedAt: true } }),
  ]);
  const doneKeys = new Set(doneDays.map((d) => `${d.weekStartDate.getTime()}:${d.dayOfWeek}`));
  for (const recipe of recipes) {
    const latest = plans
      .filter((p) => p.recipeId === recipe.id && doneKeys.has(`${p.weekStartDate.getTime()}:${p.dayOfWeek}`))
      .map((p) => addDays(p.weekStartDate, p.dayOfWeek).getTime())
      .reduce((max, t) => Math.max(max, t), 0);
    // Only undo a date this day set; a date from elsewhere (an older manual mark) stays.
    const next = latest > 0 ? new Date(latest) : recipe.lastCookedAt?.getTime() === day.getTime() ? null : recipe.lastCookedAt;
    if (next?.getTime() !== recipe.lastCookedAt?.getTime()) {
      await prisma.recipe.update({ where: { id: recipe.id }, data: { lastCookedAt: next } });
    }
  }
}

function loadWeek(householdId: string, weekStartDate: Date): Promise<PlannedEntry[]> {
  return prisma.mealPlan.findMany({
    where: { householdId, weekStartDate },
    orderBy: [{ dayOfWeek: "asc" }, { slot: "asc" }, { position: "asc" }],
    select: entrySelect,
  });
}

async function nextPosition(householdId: string, weekStartDate: Date, dayOfWeek: number, slot: number) {
  return prisma.mealPlan.count({ where: { householdId, weekStartDate, dayOfWeek, slot } });
}

// Rows numbered 0, 1, 2... within each day and slot, in the order given.
function withPositions(rows: PlanRow[]) {
  const counts = new Map<string, number>();
  return rows.map((row) => {
    const key = `${row.dayOfWeek}-${row.slot}`;
    const position = counts.get(key) ?? 0;
    counts.set(key, position + 1);
    return { ...row, position };
  });
}

// Replaces everything planned in the week with the given rows (only recipes the user still owns).
// Days marked as done keep what they have.
async function replaceWeek(householdId: string, weekStartDate: Date, rows: PlanRow[]) {
  const [owned, done] = await Promise.all([
    prisma.recipe.findMany({ where: { householdId }, select: { id: true } }).then((r) => new Set(r.map((x) => x.id))),
    doneDays(householdId, weekStartDate),
  ]);
  // Copy only the plan fields: rows may be existing entries, whose ids must not be reused.
  const data = withPositions(
    rows
      .filter((row) => owned.has(row.recipeId) && !done.has(row.dayOfWeek))
      .map(({ dayOfWeek, slot, recipeId, isLeftover }) => ({ dayOfWeek, slot, recipeId, isLeftover }))
  ).map((row) => ({ ...row, householdId, weekStartDate }));
  await prisma.$transaction([
    prisma.mealPlan.deleteMany({ where: { householdId, weekStartDate, dayOfWeek: { notIn: [...done] } } }),
    prisma.mealPlan.createMany({ data }),
  ]);
  revalidatePath("/planner");
  return loadWeek(householdId, weekStartDate);
}

export async function addRecipeToDay(
  weekStartIso: string,
  dayOfWeek: number,
  slot: number,
  recipeId: string
): Promise<PlannedEntry> {
  const householdId = await requireHouseholdId();
  assertCell(dayOfWeek, slot);
  const weekStartDate = weekStartOf(weekStartIso);

  const recipe = await prisma.recipe.findUnique({ where: { id: recipeId } });
  if (!recipe || recipe.householdId !== householdId) throw new Error("Recipe not found");
  await assertDayOpen(householdId, weekStartDate, dayOfWeek);

  const entry = await prisma.mealPlan.create({
    data: {
      householdId,
      weekStartDate,
      dayOfWeek,
      slot,
      recipeId,
      position: await nextPosition(householdId, weekStartDate, dayOfWeek, slot),
    },
    select: entrySelect,
  });

  revalidatePath("/planner");
  return entry;
}

export async function moveMealPlanEntry(id: string, dayOfWeek: number, slot: number): Promise<PlannedEntry> {
  const entry = await requireOwnEntry(id);
  assertCell(dayOfWeek, slot);
  await assertDayOpen(entry.householdId, entry.weekStartDate, entry.dayOfWeek);
  await assertDayOpen(entry.householdId, entry.weekStartDate, dayOfWeek);

  const moved = await prisma.mealPlan.update({
    where: { id },
    data: {
      dayOfWeek,
      slot,
      position: await nextPosition(entry.householdId, entry.weekStartDate, dayOfWeek, slot),
    },
    select: entrySelect,
  });

  revalidatePath("/planner");
  return moved;
}

// Swaps the recipe of a planned meal, keeping its day, slot and place.
export async function replaceMealPlanEntry(id: string, recipeId: string): Promise<PlannedEntry> {
  const entry = await requireOwnEntry(id);
  await assertDayOpen(entry.householdId, entry.weekStartDate, entry.dayOfWeek);
  const recipe = await prisma.recipe.findUnique({ where: { id: recipeId } });
  if (!recipe || recipe.householdId !== entry.householdId) throw new Error("Recipe not found");

  const replaced = await prisma.mealPlan.update({
    where: { id },
    data: { recipeId, isLeftover: false },
    select: entrySelect,
  });
  revalidatePath("/planner");
  return replaced;
}

export async function removeMealPlanEntry(id: string) {
  const entry = await requireOwnEntry(id);
  await assertDayOpen(entry.householdId, entry.weekStartDate, entry.dayOfWeek);
  await prisma.mealPlan.delete({ where: { id } });
  revalidatePath("/planner");
}

export async function setLeftover(id: string, isLeftover: boolean): Promise<PlannedEntry> {
  const current = await requireOwnEntry(id);
  await assertDayOpen(current.householdId, current.weekStartDate, current.dayOfWeek);
  const entry = await prisma.mealPlan.update({ where: { id }, data: { isLeftover }, select: entrySelect });
  revalidatePath("/planner");
  revalidatePath("/shopping-list");
  return entry;
}

// Plans the leftovers of an entry for the same meal the next day (Monday-Saturday only).
export async function addLeftoversNextDay(id: string): Promise<PlannedEntry> {
  const entry = await requireOwnEntry(id);
  if (entry.dayOfWeek >= 6) throw new Error("No next day in this week");
  const dayOfWeek = entry.dayOfWeek + 1;
  await assertDayOpen(entry.householdId, entry.weekStartDate, dayOfWeek);

  const leftover = await prisma.mealPlan.create({
    data: {
      householdId: entry.householdId,
      weekStartDate: entry.weekStartDate,
      dayOfWeek,
      slot: entry.slot,
      recipeId: entry.recipeId,
      isLeftover: true,
      position: await nextPosition(entry.householdId, entry.weekStartDate, dayOfWeek, entry.slot),
    },
    select: entrySelect,
  });

  revalidatePath("/planner");
  return leftover;
}

// Fills the chosen days' slots with random recipes; see chooseRecipes for how they are picked.
async function fillRandom(
  householdId: string,
  weekStartDate: Date,
  days: number[],
  rawOptions: unknown
): Promise<RandomResult> {
  const options = parseRandomOptions(rawOptions);
  const done = await doneDays(householdId, weekStartDate);
  days = days.filter((d) => !done.has(d));
  const [recipes, week, lastWeek, breakfastCategory] = await Promise.all([
    prisma.recipe.findMany({
      where: { householdId },
      select: {
        id: true,
        favorite: true,
        prepTime: true,
        cookTime: true,
        categories: { select: { id: true } },
      },
    }),
    loadWeek(householdId, weekStartDate),
    prisma.mealPlan.findMany({
      where: { householdId, weekStartDate: addDays(weekStartDate, -7) },
      select: { recipeId: true },
    }),
    prisma.category.findFirst({ where: { householdId, isBreakfast: true }, select: { id: true } }),
  ]);

  const inScope = (e: PlannedEntry) => days.includes(e.dayOfWeek) && options.slots.includes(e.slot);
  const replaced = options.keepExisting ? [] : week.filter(inScope);
  const kept = week.filter((e) => !replaced.includes(e));
  const occupied = new Set(kept.map((e) => `${e.dayOfWeek}-${e.slot}`));

  const cells = days
    .flatMap((dayOfWeek) => options.slots.map((slot) => ({ dayOfWeek, slot })))
    .filter((cell) => !occupied.has(`${cell.dayOfWeek}-${cell.slot}`));

  const chosen = chooseRecipes(
    recipes.map((r) => ({
      id: r.id,
      categoryIds: r.categories.map((c) => c.id),
      favorite: r.favorite,
      totalTime: (r.prepTime ?? 0) + (r.cookTime ?? 0),
    })),
    cells,
    options,
    kept.map((e) => e.recipeId),
    lastWeek.map((e) => e.recipeId),
    breakfastCategory?.id ?? null
  );

  await prisma.$transaction([
    prisma.mealPlan.deleteMany({ where: { id: { in: replaced.map((e) => e.id) } } }),
    prisma.mealPlan.createMany({
      data: chosen.map((c) => ({ ...c, householdId, weekStartDate, position: 0 })),
    }),
  ]);

  revalidatePath("/planner");
  return { entries: await loadWeek(householdId, weekStartDate), unfilled: cells.length - chosen.length };
}

export async function randomizeWeek(weekStartIso: string, options: unknown): Promise<RandomResult> {
  const householdId = await requireHouseholdId();
  return fillRandom(householdId, weekStartOf(weekStartIso), [0, 1, 2, 3, 4, 5, 6], options);
}

// Re-rolls one day: always replaces that day's meals in the chosen slots.
export async function randomizeDay(
  weekStartIso: string,
  dayOfWeek: number,
  options: unknown
): Promise<RandomResult> {
  const householdId = await requireHouseholdId();
  assertCell(dayOfWeek, 0);
  return fillRandom(householdId, weekStartOf(weekStartIso), [dayOfWeek], {
    ...parseRandomOptions(options),
    keepExisting: false,
  });
}

const AI_PLAN_PROMPT = `You plan a week of home cooking from the user's own recipe list.
Days are 0 = Monday ... 6 = Sunday. Slots are 0 = breakfast, 1 = lunch, 2 = dinner.
Rules:
- Use only recipes from the list, by their key (like "r3"). Never invent recipes.
- Fill only the requested cells, at most one recipe per cell. Leave a cell out if nothing on the list suits it.
- Follow the user's wishes (diet, days, cooking time, ingredients). Use categories and times to judge.
- Avoid repeating a recipe within the week, and prefer recipes not eaten last week, unless the user asks otherwise.
- Breakfast cells should get breakfast-like dishes.
Reply with a single JSON object only: {"plan": [{"day": 0, "slot": 2, "recipe": "r3"}]}`;

const MAX_PROMPT_LENGTH = 500;

export type AiPlanResult = RandomResult | { error: "notConfigured" | "rateLimited" | "failed" };

// Plans the week from a free-text wish ("light dinners, fish on Friday"), choosing only from
// the household's recipes. Respects the chosen slots and "keep existing" like the random fill.
export async function planWeekWithAi(weekStartIso: string, wish: string, rawOptions: unknown): Promise<AiPlanResult> {
  const member = await requireMember();
  const householdId = member.householdId;
  if (!isLlmConfigured()) return { error: "notConfigured" };
  if (await isRateLimited("ai", member.id)) return { error: "rateLimited" };

  const options = parseRandomOptions(rawOptions);
  const weekStartDate = weekStartOf(weekStartIso);
  const [recipes, week, lastWeek] = await Promise.all([
    prisma.recipe.findMany({
      where: { householdId },
      orderBy: { title: "asc" },
      select: {
        id: true,
        title: true,
        favorite: true,
        prepTime: true,
        cookTime: true,
        categories: { select: { name: true } },
      },
    }),
    loadWeek(householdId, weekStartDate),
    prisma.mealPlan.findMany({
      where: { householdId, weekStartDate: addDays(weekStartDate, -7) },
      select: { recipeId: true },
    }),
  ]);
  if (recipes.length === 0) return { entries: week, unfilled: 0 };

  const done = await doneDays(householdId, weekStartDate);
  const replaced = options.keepExisting
    ? []
    : week.filter((e) => options.slots.includes(e.slot) && !done.has(e.dayOfWeek));
  const kept = week.filter((e) => !replaced.includes(e));
  const occupied = new Set(kept.map((e) => `${e.dayOfWeek}-${e.slot}`));
  const cells = [0, 1, 2, 3, 4, 5, 6]
    .filter((dayOfWeek) => !done.has(dayOfWeek))
    .flatMap((dayOfWeek) => options.slots.map((slot) => ({ dayOfWeek, slot })))
    .filter((cell) => !occupied.has(`${cell.dayOfWeek}-${cell.slot}`));
  if (cells.length === 0) return { entries: week, unfilled: 0 };

  // Short keys instead of database ids keep the prompt small and the reply easy to check.
  const keyed = recipes.map((r, index) => ({ key: `r${index + 1}`, recipe: r }));
  const lastWeekIds = new Set(lastWeek.map((e) => e.recipeId));
  const list = keyed
    .map(({ key, recipe: r }) => {
      const minutes = (r.prepTime ?? 0) + (r.cookTime ?? 0);
      return [
        `${key}: ${r.title}`,
        r.categories.length > 0 && `[${r.categories.map((c) => c.name).join(", ")}]`,
        minutes > 0 && `${minutes} min`,
        r.favorite && "favourite",
        lastWeekIds.has(r.id) && "eaten last week",
      ]
        .filter(Boolean)
        .join(" · ");
    })
    .join("\n");
  const alreadyPlanned = kept
    .map((e) => `day ${e.dayOfWeek} slot ${e.slot}: ${keyed.find((k) => k.recipe.id === e.recipeId)?.key ?? "?"}`)
    .join("\n");

  let reply: unknown;
  try {
    reply = await completeJson(
      [
        { role: "system", content: AI_PLAN_PROMPT },
        {
          role: "user",
          content: [
            `Recipes:\n${list}`,
            `Cells to fill: ${cells.map((c) => `day ${c.dayOfWeek} slot ${c.slot}`).join("; ")}`,
            alreadyPlanned && `Already planned (keep in mind for variety):\n${alreadyPlanned}`,
            `Wishes: ${wish.trim().slice(0, MAX_PROMPT_LENGTH) || "a varied, balanced week"}`,
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ],
      { maxTokens: 2500, waitForRateLimitMs: 15_000 }
    );
  } catch (err) {
    console.error("AI week plan failed", err);
    return { error: "failed" };
  }

  const byKey = new Map(keyed.map(({ key, recipe }) => [key, recipe.id]));
  const open = new Set(cells.map((c) => `${c.dayOfWeek}-${c.slot}`));
  const plan = Array.isArray((reply as { plan?: unknown })?.plan) ? (reply as { plan: unknown[] }).plan : [];
  const chosen: { dayOfWeek: number; slot: number; recipeId: string }[] = [];
  for (const raw of plan) {
    const item = raw as { day?: unknown; slot?: unknown; recipe?: unknown };
    const dayOfWeek = Number(item.day);
    const slot = Number(item.slot);
    const recipeId = typeof item.recipe === "string" ? byKey.get(item.recipe.trim()) : undefined;
    const cell = `${dayOfWeek}-${slot}`;
    // Ignore anything outside the requested cells, unknown recipes and second picks for a cell.
    if (!recipeId || !open.has(cell)) continue;
    open.delete(cell);
    chosen.push({ dayOfWeek, slot, recipeId });
  }

  await prisma.$transaction([
    prisma.mealPlan.deleteMany({ where: { id: { in: replaced.map((e) => e.id) } } }),
    prisma.mealPlan.createMany({
      data: chosen.map((c) => ({ ...c, householdId, weekStartDate, position: 0 })),
    }),
  ]);

  revalidatePath("/planner");
  return { entries: await loadWeek(householdId, weekStartDate), unfilled: cells.length - chosen.length };
}

export async function copyPreviousWeek(weekStartIso: string): Promise<PlannedEntry[]> {
  const householdId = await requireHouseholdId();
  const weekStartDate = weekStartOf(weekStartIso);
  const previous = await loadWeek(householdId, addDays(weekStartDate, -7));
  return replaceWeek(householdId, weekStartDate, previous);
}

export async function clearWeek(weekStartIso: string): Promise<PlannedEntry[]> {
  const householdId = await requireHouseholdId();
  return replaceWeek(householdId, weekStartOf(weekStartIso), []);
}

export async function saveWeekTemplate(weekStartIso: string, name: string) {
  const householdId = await requireHouseholdId();
  const cleanName = name.trim().slice(0, MAX_TEMPLATE_NAME);
  if (!cleanName) throw new Error("Name required");

  const week = await loadWeek(householdId, weekStartOf(weekStartIso));
  const entries: PlanRow[] = week.map(({ dayOfWeek, slot, recipeId, isLeftover }) => ({
    dayOfWeek,
    slot,
    recipeId,
    isLeftover,
  }));
  await prisma.weekTemplate.create({ data: { householdId, name: cleanName, entries } });
  revalidatePath("/planner");
}

function parseTemplateEntries(value: unknown): PlanRow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw) => {
    const e = raw as Partial<PlanRow> | null;
    if (!e || typeof e.recipeId !== "string") return [];
    const dayOfWeek = Number(e.dayOfWeek);
    const slot = Number(e.slot);
    try {
      assertCell(dayOfWeek, slot);
    } catch {
      return [];
    }
    return [{ dayOfWeek, slot, recipeId: e.recipeId, isLeftover: e.isLeftover === true }];
  });
}

export async function applyWeekTemplate(templateId: string, weekStartIso: string): Promise<PlannedEntry[]> {
  const householdId = await requireHouseholdId();
  const template = await prisma.weekTemplate.findUnique({ where: { id: templateId } });
  if (!template || template.householdId !== householdId) throw new Error("Template not found");
  return replaceWeek(householdId, weekStartOf(weekStartIso), parseTemplateEntries(template.entries));
}

export async function deleteWeekTemplate(id: string) {
  const householdId = await requireHouseholdId();
  const template = await prisma.weekTemplate.findUnique({ where: { id } });
  if (!template || template.householdId !== householdId) throw new Error("Template not found");
  await prisma.weekTemplate.delete({ where: { id } });
  revalidatePath("/planner");
}
