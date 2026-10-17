import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOptionalMember } from "@/lib/session";

// Everything the signed-in person can see in the app, as one JSON file to download.
export async function GET() {
  const member = await getOptionalMember();
  if (!member) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  const householdId = member.householdId;

  const [account, members, recipes, mealPlans, shoppingList, pantry, templates, categories, doneDays] =
    await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: member.id }, select: { email: true, name: true, createdAt: true } }),
      prisma.user.findMany({ where: { householdId }, select: { name: true }, orderBy: { createdAt: "asc" } }),
      prisma.recipe.findMany({
        where: { householdId },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          title: true,
          description: true,
          servings: true,
          prepTime: true,
          cookTime: true,
          favorite: true,
          rating: true,
          lastCookedAt: true,
          isPublic: true,
          nutrition: true,
          createdAt: true,
          categories: { select: { name: true } },
          ingredients: { select: { quantity: true, unit: true, name: true, note: true } },
          steps: { orderBy: { order: "asc" }, select: { instruction: true } },
        },
      }),
      prisma.mealPlan.findMany({
        where: { householdId },
        orderBy: [{ weekStartDate: "asc" }, { dayOfWeek: "asc" }, { slot: "asc" }],
        select: { weekStartDate: true, dayOfWeek: true, slot: true, isLeftover: true, recipeId: true },
      }),
      prisma.shoppingListItem.findMany({
        where: { householdId },
        orderBy: [{ weekStartDate: "asc" }, { name: "asc" }],
        select: { weekStartDate: true, name: true, quantity: true, unit: true, section: true, checked: true },
      }),
      prisma.pantryItem.findMany({ where: { householdId }, select: { name: true } }),
      prisma.weekTemplate.findMany({ where: { householdId }, select: { name: true, entries: true, createdAt: true } }),
      prisma.category.findMany({ where: { householdId }, orderBy: { position: "asc" }, select: { name: true, isBreakfast: true } }),
      prisma.doneDay.findMany({ where: { householdId }, select: { weekStartDate: true, dayOfWeek: true } }),
    ]);

  const body = {
    exportedAt: new Date().toISOString(),
    account,
    household: { members: members.map((m) => m.name ?? null) },
    categories,
    recipes: recipes.map(({ categories: cats, steps, ...recipe }) => ({
      ...recipe,
      categories: cats.map((c) => c.name),
      steps: steps.map((s) => s.instruction),
    })),
    mealPlans,
    doneDays,
    shoppingList,
    pantry: pantry.map((p) => p.name),
    templates,
  };

  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="da-chef-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
