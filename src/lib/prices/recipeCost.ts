import { prisma } from "@/lib/prisma";
import { itemKey } from "@/lib/storeSections";
import { loadMatches } from "./matcher";
import { priceOffer, toNeed, type RecipeCost } from "./pricing";

// Costs for the household's recipes (null when no ingredient could be priced yet), plus the
// ingredient names that still need matching to store products.
export async function recipeCosts(
  householdId: string,
  recipeIds: string[]
): Promise<{ costs: Map<string, RecipeCost | null>; unmatched: string[] }> {
  const recipes = await prisma.recipe.findMany({
    where: { id: { in: recipeIds }, householdId },
    select: { id: true, servings: true, ingredients: { select: { name: true, quantity: true, unit: true } } },
  });
  const names = recipes.flatMap((r) => r.ingredients.map((i) => i.name));
  const matches = await loadMatches(householdId, names);

  const costs = new Map<string, RecipeCost | null>();
  for (const recipe of recipes) {
    let total = 0;
    let priced = 0;
    let counted = 0;
    for (const ingredient of recipe.ingredients) {
      const need = toNeed(ingredient.quantity, ingredient.unit);
      if (!need) continue;
      counted++;
      const match = matches.get(itemKey(ingredient.name));
      if (!match || match.category === null) continue;
      let cheapest: number | null = null;
      for (const product of match.products) {
        const used = priceOffer(product, need, match.gramsPerPiece).usedCost;
        if (used !== null && (cheapest === null || used < cheapest)) cheapest = used;
      }
      if (cheapest !== null) {
        total += cheapest;
        priced++;
      }
    }
    costs.set(
      recipe.id,
      priced === 0 ? null : { total, perServing: total / Math.max(1, recipe.servings), priced, counted }
    );
  }

  const unmatched = [...new Set(names.map(itemKey))].filter((name) => !matches.has(name));
  return { costs, unmatched };
}
