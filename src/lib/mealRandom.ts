export const SLOTS = [0, 1, 2] as const; // breakfast, lunch, dinner
export const BREAKFAST = 0;
export const QUICK_MINUTES = 30;
const WEEKDAYS = 5; // Monday-Friday are dayOfWeek 0-4

export type RandomOptions = {
  slots: number[];
  quickOnWeekdays: boolean;
  favoritesOnly: boolean;
  categoryId: string | null;
  // Fill only empty slots instead of replacing what's planned.
  keepExisting: boolean;
};

export const DEFAULT_RANDOM_OPTIONS: RandomOptions = {
  slots: [2],
  quickOnWeekdays: false,
  favoritesOnly: false,
  categoryId: null,
  keepExisting: true,
};

export type RandomRecipe = {
  id: string;
  categoryIds: string[];
  favorite: boolean;
  totalTime: number;
};

// Validates options coming from the client (or localStorage).
export function parseRandomOptions(value: unknown): RandomOptions {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const slots = Array.isArray(v.slots)
    ? SLOTS.filter((slot) => (v.slots as unknown[]).includes(slot))
    : DEFAULT_RANDOM_OPTIONS.slots;
  return {
    slots: slots.length > 0 ? slots : DEFAULT_RANDOM_OPTIONS.slots,
    quickOnWeekdays: v.quickOnWeekdays === true,
    favoritesOnly: v.favoritesOnly === true,
    categoryId: typeof v.categoryId === "string" && v.categoryId ? v.categoryId : null,
    keepExisting: v.keepExisting !== false,
  };
}

function pick<T>(items: T[], random: () => number): T {
  return items[Math.floor(random() * items.length)];
}

type Cell = { dayOfWeek: number; slot: number };

// Chooses a recipe for each cell, honouring the filters and avoiding repeats:
// first recipes not planned this week or last week, then ones not planned this week, then anything.
// Breakfast slots use the breakfast category when it has recipes (and other slots avoid them).
// Cells where no recipe passes the filters are left out of the result.
export function chooseRecipes(
  recipes: RandomRecipe[],
  cells: Cell[],
  options: RandomOptions,
  plannedThisWeek: Iterable<string>,
  plannedLastWeek: Iterable<string>,
  breakfastCategoryId: string | null,
  random: () => number = Math.random
): (Cell & { recipeId: string })[] {
  const isBreakfast = (r: RandomRecipe) => breakfastCategoryId !== null && r.categoryIds.includes(breakfastCategoryId);
  const usedThisWeek = new Set(plannedThisWeek);
  const usedLastWeek = new Set(plannedLastWeek);
  const base = recipes.filter(
    (r) =>
      (!options.favoritesOnly || r.favorite) && (!options.categoryId || r.categoryIds.includes(options.categoryId))
  );
  const breakfastPool = base.filter(isBreakfast);
  const mainPool = base.filter((r) => !isBreakfast(r));

  const result: (Cell & { recipeId: string })[] = [];
  for (const cell of cells) {
    let pool = cell.slot === BREAKFAST ? breakfastPool : mainPool;
    if (pool.length === 0) pool = base;
    if (options.quickOnWeekdays && cell.dayOfWeek < WEEKDAYS) {
      pool = pool.filter((r) => r.totalTime > 0 && r.totalTime <= QUICK_MINUTES);
    }
    if (pool.length === 0) continue;

    const fresh = pool.filter((r) => !usedThisWeek.has(r.id) && !usedLastWeek.has(r.id));
    const notThisWeek = pool.filter((r) => !usedThisWeek.has(r.id));
    const chosen = pick(fresh.length ? fresh : notThisWeek.length ? notThisWeek : pool, random);
    usedThisWeek.add(chosen.id);
    result.push({ ...cell, recipeId: chosen.id });
  }
  return result;
}
