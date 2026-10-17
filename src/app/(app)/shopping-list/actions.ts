"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getWeekStart } from "@/lib/week";
import { aggregateIngredients } from "@/lib/aggregateIngredients";
import { classifyIngredients, rememberSection } from "@/lib/sectionClassifier";
import { isStoreSection, itemKey } from "@/lib/storeSections";
import { scheduleMatching } from "@/lib/prices/matchQueue";
import { categoryProducts, matchCategories, matchIngredients } from "@/lib/prices/matcher";
import type { PricedProduct } from "@/lib/prices/pricing";
import { resolveIngredientName } from "@/lib/ingredients/aliases";
import { normalizeUnit } from "@/lib/ingredients/normalize";

async function requireHouseholdId() {
  return (await requireMember()).householdId;
}

async function requireOwnItem(id: string) {
  const householdId = await requireHouseholdId();
  const item = await prisma.shoppingListItem.findUnique({ where: { id } });
  if (!item || item.householdId !== householdId) throw new Error("Item not found");
  return item;
}

async function pantryKeys(householdId: string) {
  const pantry = await prisma.pantryItem.findMany({ where: { householdId }, select: { name: true } });
  return new Set(pantry.map((p) => p.name));
}

// Rebuilds the shopping list for a week from that week's planned recipes, leaving out pantry
// items and days marked as done, and grouping by store section. Keeps the checked state of items
// that are still on it.
export async function generateShoppingList(weekStartIso: string) {
  const householdId = await requireHouseholdId();
  const weekStartDate = getWeekStart(new Date(weekStartIso));

  // Leftovers come from a meal cooked earlier, so they need no extra ingredients.
  const done = (await prisma.doneDay.findMany({ where: { householdId, weekStartDate } })).map((d) => d.dayOfWeek);
  const [mealPlans, pantry, existing] = await Promise.all([
    prisma.mealPlan.findMany({
      where: { householdId, weekStartDate, isLeftover: false, dayOfWeek: { notIn: done } },
      include: { recipe: { include: { ingredients: true } } },
    }),
    pantryKeys(householdId),
    prisma.shoppingListItem.findMany({ where: { householdId, weekStartDate } }),
  ]);

  const needed = mealPlans
    .flatMap((mp) => mp.recipe.ingredients)
    .filter((i) => !pantry.has(itemKey(i.name)));
  const aggregated = aggregateIngredients(needed);
  const sections = await classifyIngredients(
    householdId,
    aggregated.map((i) => i.name)
  );
  const checked = new Set(existing.filter((i) => i.checked).map((i) => itemKey(i.name)));

  await prisma.$transaction([
    prisma.shoppingListItem.deleteMany({ where: { householdId, weekStartDate } }),
    prisma.shoppingListItem.createMany({
      data: aggregated.map((item) => ({
        householdId,
        weekStartDate,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        section: sections.get(itemKey(item.name)) ?? "other",
        checked: checked.has(itemKey(item.name)),
      })),
    }),
  ]);

  // Find store prices for new names after the response is sent; the list refreshes to show them.
  scheduleMatching(householdId, aggregated.map((i) => i.name), { now: true });
  revalidatePath("/shopping-list");
}

// The planner's button: rebuild the week's list, then open it.
export async function generateAndOpenShoppingList(weekStartIso: string) {
  await generateShoppingList(weekStartIso);
  redirect(`/shopping-list?week=${weekStartIso}`);
}

export async function addShoppingListItem(weekStartIso: string, name: string, quantity: number, unit: string) {
  const householdId = await requireHouseholdId();
  const weekStartDate = getWeekStart(new Date(weekStartIso));
  if (!name.trim()) return;
  const cleanName = await resolveIngredientName(householdId, name);
  const cleanUnit = normalizeUnit(unit);

  // Already on the list with the same unit ("Лук" when "лук" is there): add to that line instead.
  const unchecked = await prisma.shoppingListItem.findMany({ where: { householdId, weekStartDate, checked: false } });
  const existing = unchecked.find(
    (i) => itemKey(i.name) === itemKey(cleanName) && normalizeUnit(i.unit) === cleanUnit
  );
  if (existing) {
    await prisma.shoppingListItem.update({
      where: { id: existing.id },
      data: { quantity: existing.quantity + (quantity || 1) },
    });
    revalidatePath("/shopping-list");
    return;
  }

  const sections = await classifyIngredients(householdId, [cleanName]);
  await prisma.shoppingListItem.create({
    data: {
      householdId,
      weekStartDate,
      name: cleanName,
      quantity: quantity || 1,
      unit: cleanUnit,
      section: sections.get(itemKey(cleanName)) ?? "other",
    },
  });
  scheduleMatching(householdId, [cleanName], { now: true });
  revalidatePath("/shopping-list");
}

export async function toggleShoppingListItem(id: string, checked: boolean) {
  await requireOwnItem(id);
  await prisma.shoppingListItem.update({ where: { id }, data: { checked } });
  revalidatePath("/shopping-list");
}

export async function deleteShoppingListItem(id: string) {
  await requireOwnItem(id);
  await prisma.shoppingListItem.delete({ where: { id } });
  revalidatePath("/shopping-list");
}

// Moves an item to another section and remembers it for next time.
export async function setItemSection(id: string, section: string) {
  const item = await requireOwnItem(id);
  if (!isStoreSection(section)) throw new Error("Invalid section");
  await prisma.shoppingListItem.update({ where: { id }, data: { section } });
  await rememberSection(item.householdId, item.name, section);
  revalidatePath("/shopping-list");
}

export async function clearShoppingList(weekStartIso: string) {
  const householdId = await requireHouseholdId();
  const weekStartDate = getWeekStart(new Date(weekStartIso));

  await prisma.shoppingListItem.deleteMany({ where: { householdId, weekStartDate } });
  revalidatePath("/shopping-list");
}

export async function addPantryItem(name: string) {
  const householdId = await requireHouseholdId();
  const key = name.trim() ? itemKey(await resolveIngredientName(householdId, name)) : "";
  if (!key) return;
  await prisma.pantryItem.upsert({
    where: { householdId_name: { householdId, name: key } },
    create: { householdId, name: key },
    update: {},
  });
  revalidatePath("/shopping-list");
}

// "Always at home": adds the item to the pantry and takes it off this list.
export async function moveItemToPantry(id: string) {
  const item = await requireOwnItem(id);
  const key = itemKey(item.name);
  await prisma.$transaction([
    prisma.pantryItem.upsert({
      where: { householdId_name: { householdId: item.householdId, name: key } },
      create: { householdId: item.householdId, name: key },
      update: {},
    }),
    prisma.shoppingListItem.delete({ where: { id } }),
  ]);
  revalidatePath("/shopping-list");
}

export async function removePantryItem(id: string) {
  const householdId = await requireHouseholdId();
  const item = await prisma.pantryItem.findUnique({ where: { id } });
  if (!item || item.householdId !== householdId) throw new Error("Item not found");
  await prisma.pantryItem.delete({ where: { id } });
  revalidatePath("/shopping-list");
}

// ---- Store products for an item ----

export type ProductPicker = {
  category: number | null;
  selectedIds: string[];
  categories: { code: number; label: string }[];
  products: PricedProduct[];
};

// What the "choose products" view needs: the item's current match and the products of its type.
export async function getProductPicker(itemName: string): Promise<ProductPicker> {
  const householdId = await requireHouseholdId();
  const match = await prisma.ingredientMatch.findUnique({
    where: { householdId_name: { householdId, name: itemKey(itemName) } },
  });
  const category = match?.category ?? null;
  const [categories, products] = await Promise.all([
    matchCategories(),
    category === null ? Promise.resolve([]) : categoryProducts(category),
  ]);
  return { category, selectedIds: match?.productIds ?? [], categories, products };
}

export async function getCategoryProducts(category: number): Promise<PricedProduct[]> {
  await requireHouseholdId();
  return categoryProducts(category);
}

// The user's own choice of products for an ingredient; never replaced by the AI.
export async function setIngredientProducts(itemName: string, category: number, productIds: string[]) {
  const householdId = await requireHouseholdId();
  const name = itemKey(itemName);
  const valid = await prisma.product.findMany({
    where: { id: { in: productIds }, category },
    select: { id: true },
  });
  const data = { category, productIds: valid.map((p) => p.id), manual: true, matchedAt: new Date() };
  await prisma.ingredientMatch.upsert({
    where: { householdId_name: { householdId, name } },
    create: { householdId, name, ...data },
    update: data,
  });
  revalidatePath("/shopping-list");
}

export async function setIngredientNotSold(itemName: string) {
  const householdId = await requireHouseholdId();
  const name = itemKey(itemName);
  const data = { category: null, productIds: [], manual: true, matchedAt: new Date() };
  await prisma.ingredientMatch.upsert({
    where: { householdId_name: { householdId, name } },
    create: { householdId, name, ...data },
    update: data,
  });
  revalidatePath("/shopping-list");
}

// Forgets the match (also a hand-picked one) and lets the AI look again, right away.
export async function rematchIngredient(itemName: string) {
  const householdId = await requireHouseholdId();
  const name = itemKey(itemName);
  await prisma.ingredientMatch.deleteMany({ where: { householdId, name } });
  await matchIngredients(householdId, [name], { budgetMs: 30_000 });
  revalidatePath("/shopping-list");
}
