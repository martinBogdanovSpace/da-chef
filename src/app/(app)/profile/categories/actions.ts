"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { cleanCategoryName, type CategoryOption } from "@/lib/categories";

export type CategoryResult = { category: CategoryOption } | { error: "duplicate" | "empty" };

async function requireHouseholdId() {
  return (await requireMember()).householdId;
}

async function requireOwnCategory(id: string) {
  const householdId = await requireHouseholdId();
  const category = await prisma.category.findUnique({ where: { id } });
  if (!category || category.householdId !== householdId) throw new Error("Category not found");
  return category;
}

// Categories show up on most pages (recipes, form, planner), so refresh everything.
function revalidateAll() {
  revalidatePath("/", "layout");
}

async function nameTaken(householdId: string, name: string, exceptId?: string) {
  const existing = await prisma.category.findMany({ where: { householdId }, select: { id: true, name: true } });
  const key = name.toLocaleLowerCase();
  return existing.some((c) => c.id !== exceptId && c.name.toLocaleLowerCase() === key);
}

const select = { id: true, name: true, isBreakfast: true } as const;

export async function createCategory(rawName: string): Promise<CategoryResult> {
  const householdId = await requireHouseholdId();
  const name = cleanCategoryName(rawName);
  if (!name) return { error: "empty" };
  if (await nameTaken(householdId, name)) return { error: "duplicate" };

  const position = await prisma.category.count({ where: { householdId } });
  const category = await prisma.category.create({ data: { householdId, name, position }, select });
  revalidateAll();
  return { category };
}

export async function renameCategory(id: string, rawName: string): Promise<CategoryResult> {
  const existing = await requireOwnCategory(id);
  const name = cleanCategoryName(rawName);
  if (!name) return { error: "empty" };
  if (await nameTaken(existing.householdId, name, id)) return { error: "duplicate" };

  const category = await prisma.category.update({ where: { id }, data: { name }, select });
  revalidateAll();
  return { category };
}

// Recipes stay; they just lose this category.
export async function deleteCategory(id: string) {
  await requireOwnCategory(id);
  await prisma.category.delete({ where: { id } });
  revalidateAll();
}

export async function reorderCategories(ids: string[]) {
  const householdId = await requireHouseholdId();
  const owned = await prisma.category.findMany({ where: { householdId }, select: { id: true } });
  const ownedIds = new Set(owned.map((c) => c.id));
  const ordered = ids.filter((id) => ownedIds.has(id));

  await prisma.$transaction(
    ordered.map((id, position) => prisma.category.update({ where: { id }, data: { position } }))
  );
  revalidateAll();
}

// The planner fills breakfast slots from this category; null means breakfasts come from all recipes.
export async function setBreakfastCategory(id: string | null) {
  const householdId = id ? (await requireOwnCategory(id)).householdId : await requireHouseholdId();
  await prisma.$transaction([
    prisma.category.updateMany({ where: { householdId }, data: { isBreakfast: false } }),
    ...(id ? [prisma.category.update({ where: { id }, data: { isBreakfast: true } })] : []),
  ]);
  revalidateAll();
}
