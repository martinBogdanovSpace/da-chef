// Estimated nutrition per serving, as stored on Recipe.nutrition.
export type Nutrition = { kcal: number; protein: number; fat: number; carbs: number };

function nonNegative(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? parseFloat(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

export function parseNutrition(value: unknown): Nutrition | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const kcal = nonNegative(v.kcal);
  const protein = nonNegative(v.protein);
  const fat = nonNegative(v.fat);
  const carbs = nonNegative(v.carbs);
  if (kcal === null || protein === null || fat === null || carbs === null) return null;
  return { kcal, protein, fat, carbs };
}
