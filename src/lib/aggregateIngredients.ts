export type RawIngredient = { name: string; quantity: number; unit: string };
export type AggregatedIngredient = { name: string; quantity: number; unit: string };

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

// Sums quantities for ingredients that share the same name and unit (case/whitespace-insensitive).
// Ingredients with the same name but different units are kept as separate lines.
export function aggregateIngredients(ingredients: RawIngredient[]): AggregatedIngredient[] {
  const byKey = new Map<string, AggregatedIngredient>();

  for (const ingredient of ingredients) {
    const name = ingredient.name.trim();
    const unit = ingredient.unit.trim();
    const key = `${normalize(name)}|${normalize(unit)}`;

    const existing = byKey.get(key);
    if (existing) {
      existing.quantity += ingredient.quantity;
    } else {
      byKey.set(key, { name, quantity: ingredient.quantity, unit });
    }
  }

  return Array.from(byKey.values()).sort((a, b) => a.name.localeCompare(b.name));
}
