"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getWeekStart } from "@/lib/week";

export type PlannedEntry = { id: string; dayOfWeek: number; recipeId: string };

async function requireUserId() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Not authenticated");
  return session.user.id;
}

async function userRecipeIds(userId: string) {
  const recipes = await prisma.recipe.findMany({ where: { userId }, select: { id: true } });
  return recipes.map((r) => r.id);
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export async function addRecipeToDay(
  weekStartIso: string,
  dayOfWeek: number,
  recipeId: string
): Promise<PlannedEntry> {
  const userId = await requireUserId();
  const weekStartDate = getWeekStart(new Date(weekStartIso));

  const recipe = await prisma.recipe.findUnique({ where: { id: recipeId } });
  if (!recipe || recipe.userId !== userId) throw new Error("Recipe not found");

  const position = await prisma.mealPlan.count({ where: { userId, weekStartDate, dayOfWeek } });
  const entry = await prisma.mealPlan.create({
    data: { userId, weekStartDate, dayOfWeek, recipeId, position },
  });

  revalidatePath("/planner");
  return { id: entry.id, dayOfWeek: entry.dayOfWeek, recipeId: entry.recipeId };
}

export async function removeMealPlanEntry(id: string) {
  const userId = await requireUserId();
  const entry = await prisma.mealPlan.findUnique({ where: { id } });
  if (!entry || entry.userId !== userId) throw new Error("Entry not found");

  await prisma.mealPlan.delete({ where: { id } });
  revalidatePath("/planner");
}

// Replaces whatever is planned for the day with one random recipe.
export async function randomizeDay(weekStartIso: string, dayOfWeek: number): Promise<PlannedEntry | null> {
  const userId = await requireUserId();
  const ids = await userRecipeIds(userId);
  if (ids.length === 0) return null;

  const weekStartDate = getWeekStart(new Date(weekStartIso));
  const [, entry] = await prisma.$transaction([
    prisma.mealPlan.deleteMany({ where: { userId, weekStartDate, dayOfWeek } }),
    prisma.mealPlan.create({
      data: { userId, weekStartDate, dayOfWeek, recipeId: pickRandom(ids), position: 0 },
    }),
  ]);

  revalidatePath("/planner");
  return { id: entry.id, dayOfWeek: entry.dayOfWeek, recipeId: entry.recipeId };
}

// Replaces the whole week with one random recipe per day.
export async function randomizeWeek(weekStartIso: string): Promise<PlannedEntry[]> {
  const userId = await requireUserId();
  const ids = await userRecipeIds(userId);
  if (ids.length === 0) return [];

  const weekStartDate = getWeekStart(new Date(weekStartIso));
  const results = await prisma.$transaction([
    prisma.mealPlan.deleteMany({ where: { userId, weekStartDate } }),
    ...Array.from({ length: 7 }, (_, dayOfWeek) =>
      prisma.mealPlan.create({
        data: { userId, weekStartDate, dayOfWeek, recipeId: pickRandom(ids), position: 0 },
      })
    ),
  ]);

  revalidatePath("/planner");
  return results.slice(1).map((e) => {
    const entry = e as { id: string; dayOfWeek: number; recipeId: string };
    return { id: entry.id, dayOfWeek: entry.dayOfWeek, recipeId: entry.recipeId };
  });
}
