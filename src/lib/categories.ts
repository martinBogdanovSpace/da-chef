import { prisma } from "@/lib/prisma";

export type CategoryOption = { id: string; name: string; isBreakfast: boolean };

const MAX_NAME_LENGTH = 40;

export function cleanCategoryName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, MAX_NAME_LENGTH);
}

export function getCategories(householdId: string): Promise<CategoryOption[]> {
  return prisma.category.findMany({
    where: { householdId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, isBreakfast: true },
  });
}

// Of the given ids, the ones that are categories of this household (so a recipe can't use someone else's).
export async function ownCategoryIds(householdId: string, ids: unknown): Promise<string[]> {
  if (!Array.isArray(ids)) return [];
  const wanted = ids.filter((id): id is string => typeof id === "string");
  if (wanted.length === 0) return [];
  const owned = await prisma.category.findMany({
    where: { householdId, id: { in: wanted } },
    select: { id: true },
  });
  return owned.map((c) => c.id);
}
