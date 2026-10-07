import { normalizeUnit } from "@/lib/ingredients/normalize";

export type RawIngredient = { name: string; quantity: number; unit: string };
export type AggregatedIngredient = { name: string; quantity: number; unit: string };

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase();
}

// Metric units that can be added up after converting to a base unit (grams or millilitres).
type Family = "mass" | "volume";
const CONVERTIBLE: Record<string, { family: Family; factor: number; cyrillic: boolean }> = {
  г: { family: "mass", factor: 1, cyrillic: true },
  гр: { family: "mass", factor: 1, cyrillic: true },
  "гр.": { family: "mass", factor: 1, cyrillic: true },
  грама: { family: "mass", factor: 1, cyrillic: true },
  кг: { family: "mass", factor: 1000, cyrillic: true },
  "кг.": { family: "mass", factor: 1000, cyrillic: true },
  g: { family: "mass", factor: 1, cyrillic: false },
  gr: { family: "mass", factor: 1, cyrillic: false },
  kg: { family: "mass", factor: 1000, cyrillic: false },
  мл: { family: "volume", factor: 1, cyrillic: true },
  "мл.": { family: "volume", factor: 1, cyrillic: true },
  л: { family: "volume", factor: 1000, cyrillic: true },
  "л.": { family: "volume", factor: 1000, cyrillic: true },
  литър: { family: "volume", factor: 1000, cyrillic: true },
  литра: { family: "volume", factor: 1000, cyrillic: true },
  ml: { family: "volume", factor: 1, cyrillic: false },
  l: { family: "volume", factor: 1000, cyrillic: false },
};

const LABELS: Record<Family, { small: [string, string]; large: [string, string] }> = {
  mass: { small: ["гр", "g"], large: ["кг", "kg"] },
  volume: { small: ["мл", "ml"], large: ["л", "l"] },
};

// 1500 гр -> 1.5 кг, 750 мл stays 750 мл; spelled in the alphabet the recipes used.
function present(family: Family, base: number, cyrillic: boolean): { quantity: number; unit: string } {
  const labels = LABELS[family];
  const script = cyrillic ? 0 : 1;
  if (base >= 1000) return { quantity: Math.round(base) / 1000, unit: labels.large[script] };
  return { quantity: Math.round(base * 10) / 10, unit: labels.small[script] };
}

// Sums quantities of the same ingredient (name compared ignoring case and spacing).
// Grams/kilograms and millilitres/litres are converted so they add up; other units
// (бр, с.л., ...) only merge with the same unit, and different units stay separate lines.
export function aggregateIngredients(ingredients: RawIngredient[]): AggregatedIngredient[] {
  type Group = { name: string; quantity: number; unit: string; family?: Family; cyrillic: boolean };
  const groups = new Map<string, Group>();

  for (const ingredient of ingredients) {
    const name = ingredient.name.trim();
    const unit = normalizeUnit(ingredient.unit);
    const convertible = CONVERTIBLE[normalize(unit)];
    const key = `${normalize(name)}|${convertible ? convertible.family : normalize(unit)}`;
    const quantity = convertible ? ingredient.quantity * convertible.factor : ingredient.quantity;

    const existing = groups.get(key);
    if (existing) {
      existing.quantity += quantity;
    } else {
      groups.set(key, {
        name,
        quantity,
        unit,
        family: convertible?.family,
        cyrillic: convertible?.cyrillic ?? true,
      });
    }
  }

  return Array.from(groups.values())
    .map((g) =>
      g.family && g.quantity > 0
        ? { name: g.name, ...present(g.family, g.quantity, g.cyrillic) }
        : { name: g.name, quantity: g.quantity, unit: g.unit }
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}
