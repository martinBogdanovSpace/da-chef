"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getWeekStart } from "@/lib/week";
import { aggregateIngredients } from "@/lib/aggregateIngredients";

async function requireUserId() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Not authenticated");
  return session.user.id;
}

// Rebuilds the shopping list for a week from that week's planned recipes.
// Preserves the checked state of items that still match by name+unit.
export async function generateShoppingList(weekStartIso: string) {
  const userId = await requireUserId();
  const weekStartDate = getWeekStart(new Date(weekStartIso));

  const mealPlans = await prisma.mealPlan.findMany({
    where: { userId, weekStartDate },
    include: { recipe: { include: { ingredients: true } } },
  });

  const allIngredients = mealPlans.flatMap((mp) => mp.recipe.ingredients);
  const aggregated = aggregateIngredients(allIngredients);

  const existing = await prisma.shoppingListItem.findMany({ where: { userId, weekStartDate } });
  const checkedByKey = new Map(
    existing.map((item) => [`${item.name.toLowerCase()}|${item.unit.toLowerCase()}`, item.checked])
  );

  await prisma.$transaction([
    prisma.shoppingListItem.deleteMany({ where: { userId, weekStartDate } }),
    prisma.shoppingListItem.createMany({
      data: aggregated.map((item) => ({
        userId,
        weekStartDate,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        checked: checkedByKey.get(`${item.name.toLowerCase()}|${item.unit.toLowerCase()}`) ?? false,
      })),
    }),
  ]);

  revalidatePath("/shopping-list");
}

export async function addShoppingListItem(weekStartIso: string, name: string, quantity: number, unit: string) {
  const userId = await requireUserId();
  const weekStartDate = getWeekStart(new Date(weekStartIso));
  if (!name.trim()) return;

  await prisma.shoppingListItem.create({
    data: { userId, weekStartDate, name: name.trim(), quantity: quantity || 1, unit: unit.trim() },
  });
  revalidatePath("/shopping-list");
}

export async function toggleShoppingListItem(id: string, checked: boolean) {
  const userId = await requireUserId();
  const item = await prisma.shoppingListItem.findUnique({ where: { id } });
  if (!item || item.userId !== userId) throw new Error("Item not found");

  await prisma.shoppingListItem.update({ where: { id }, data: { checked } });
  revalidatePath("/shopping-list");
}

export async function deleteShoppingListItem(id: string) {
  const userId = await requireUserId();
  const item = await prisma.shoppingListItem.findUnique({ where: { id } });
  if (!item || item.userId !== userId) throw new Error("Item not found");

  await prisma.shoppingListItem.delete({ where: { id } });
  revalidatePath("/shopping-list");
}

export async function clearShoppingList(weekStartIso: string) {
  const userId = await requireUserId();
  const weekStartDate = getWeekStart(new Date(weekStartIso));

  await prisma.shoppingListItem.deleteMany({ where: { userId, weekStartDate } });
  revalidatePath("/shopping-list");
}
