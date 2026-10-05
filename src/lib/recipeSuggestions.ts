import { prisma } from "@/lib/prisma";
import type { Dictionary } from "@/lib/i18n/dictionaries";

const MAX_INGREDIENTS = 300;

// Distinct values ignoring case, most used first, keeping the spelling seen most often.
function rankDistinct(values: string[]): string[] {
  const groups = new Map<string, Map<string, number>>();
  for (const raw of values) {
    const value = raw.trim();
    if (!value) continue;
    const key = value.toLocaleLowerCase();
    const spellings = groups.get(key) ?? new Map<string, number>();
    spellings.set(value, (spellings.get(value) ?? 0) + 1);
    groups.set(key, spellings);
  }
  return [...groups.values()]
    .map((spellings) => {
      const [best] = [...spellings.entries()].sort((a, b) => b[1] - a[1]);
      const total = [...spellings.values()].reduce((sum, n) => sum + n, 0);
      return { value: best[0], total };
    })
    .sort((a, b) => b.total - a.total)
    .map((entry) => entry.value);
}

// Autocomplete data for the recipe form, built from the household's recipes.
export async function getRecipeSuggestions(householdId: string, t: Dictionary) {
  const ingredients = await prisma.ingredient.findMany({
    where: { recipe: { householdId } },
    select: { name: true, unit: true },
  });

  const units = rankDistinct(ingredients.map((i) => i.unit));
  const unitKeys = new Set(units.map((u) => u.toLocaleLowerCase()));

  return {
    ingredients: rankDistinct(ingredients.map((i) => i.name)).slice(0, MAX_INGREDIENTS),
    units: [...units, ...t.form.commonUnits.filter((u) => !unitKeys.has(u.toLocaleLowerCase()))],
  };
}
