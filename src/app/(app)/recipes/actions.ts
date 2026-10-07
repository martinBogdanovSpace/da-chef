"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireMember, type Member } from "@/lib/session";
import { getDictionary } from "@/lib/i18n/server";
import { ownCategoryIds } from "@/lib/categories";
import { completeJson, isLlmConfigured } from "@/lib/llm";
import { isRateLimited } from "@/lib/rateLimit";
import { parseNutrition, type Nutrition } from "@/lib/nutrition";
import { ingredientLabel } from "@/lib/ingredients/normalize";
import { applyAliases, scheduleCanonicalize } from "@/lib/ingredients/aliases";

export type RecipeFormValues = {
  title: string;
  description: string;
  servings: number;
  prepTime: number | null;
  cookTime: number | null;
  categoryIds: string[];
  ingredients: { name: string; quantity: number; unit: string; note?: string | null }[];
  steps: { instruction: string }[];
};

export type AiError = "notConfigured" | "rateLimited" | "failed";

// The recipe, if it belongs to the signed-in user's household.
async function requireOwnRecipe(id: string) {
  const member = await requireMember();
  const recipe = await prisma.recipe.findUnique({ where: { id } });
  if (!recipe || recipe.householdId !== member.householdId) {
    throw new Error("Recipe not found");
  }
  return { member, recipe };
}

function revalidateRecipe(id: string) {
  revalidatePath("/recipes");
  revalidatePath(`/recipes/${id}`);
}

// Recipe fields for create/update; categories are limited to the household's own, and ingredient
// lines are cleaned up and use the household's main names.
async function contentData(householdId: string, values: RecipeFormValues, mode: "create" | "update") {
  const [categoryIds, ingredients] = await Promise.all([
    ownCategoryIds(householdId, values.categoryIds),
    applyAliases(householdId, values.ingredients),
  ]);
  const categories = categoryIds.map((id) => ({ id }));
  return {
    title: values.title,
    description: values.description || null,
    servings: values.servings,
    prepTime: values.prepTime,
    cookTime: values.cookTime,
    categories: mode === "create" ? { connect: categories } : { set: categories },
    ingredients: {
      create: ingredients.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        unit: i.unit,
        note: i.note,
      })),
    },
    steps: {
      create: values.steps.map((s, index) => ({
        order: index,
        instruction: s.instruction,
      })),
    },
  };
}

async function createFor(member: Member, values: RecipeFormValues) {
  const recipe = await prisma.recipe.create({
    data: {
      householdId: member.householdId,
      userId: member.id,
      ...(await contentData(member.householdId, values, "create")),
    },
    include: { ingredients: { select: { name: true } } },
  });
  checkNewNames(member.householdId, recipe.ingredients);
  return recipe;
}

// Names the household hasn't used before are checked against its other names after the response.
function checkNewNames(householdId: string, ingredients: { name: string }[]) {
  scheduleCanonicalize(householdId, ingredients.map((i) => i.name));
}

export async function createRecipe(values: RecipeFormValues) {
  const member = await requireMember();
  const recipe = await createFor(member, values);

  revalidatePath("/recipes");
  redirect(`/recipes/${recipe.id}`);
}

export async function updateRecipe(id: string, values: RecipeFormValues) {
  const { member } = await requireOwnRecipe(id);
  // The nutrition estimate no longer matches once the ingredients change.
  const data = { ...(await contentData(member.householdId, values, "update")), nutrition: Prisma.DbNull };

  const [, , recipe] = await prisma.$transaction([
    prisma.ingredient.deleteMany({ where: { recipeId: id } }),
    prisma.step.deleteMany({ where: { recipeId: id } }),
    prisma.recipe.update({ where: { id }, data, include: { ingredients: { select: { name: true } } } }),
  ]);
  checkNewNames(member.householdId, recipe.ingredients);

  revalidateRecipe(id);
  redirect(`/recipes/${id}`);
}

export async function deleteRecipe(id: string) {
  await requireOwnRecipe(id);

  await prisma.recipe.delete({ where: { id } });
  revalidatePath("/recipes");
  redirect("/recipes");
}

async function loadContent(id: string) {
  const [ingredients, steps, categories] = await Promise.all([
    prisma.ingredient.findMany({ where: { recipeId: id } }),
    prisma.step.findMany({ where: { recipeId: id }, orderBy: { order: "asc" } }),
    prisma.category.findMany({ where: { recipes: { some: { id } } }, select: { id: true, name: true } }),
  ]);
  return { ingredients, steps, categories };
}

// Copies the content (not favourite, rating or cooking history) and opens the copy for editing.
export async function duplicateRecipe(id: string) {
  const { member, recipe } = await requireOwnRecipe(id);
  const t = await getDictionary();
  const { ingredients, steps, categories } = await loadContent(id);

  const copy = await createFor(member, {
    title: t.recipes.copyTitle(recipe.title),
    description: recipe.description ?? "",
    servings: recipe.servings,
    prepTime: recipe.prepTime,
    cookTime: recipe.cookTime,
    categoryIds: categories.map((c) => c.id),
    ingredients,
    steps,
  });

  revalidatePath("/recipes");
  redirect(`/recipes/${copy.id}/edit`);
}

// Saves someone's public recipe into the user's own household. Categories carry over
// when the household has one with the same name.
export async function saveRecipeToMine(id: string) {
  const member = await requireMember();
  const recipe = await prisma.recipe.findUnique({ where: { id } });
  if (!recipe || !recipe.isPublic) throw new Error("Recipe not found");

  const { ingredients, steps, categories } = await loadContent(id);
  const names = new Set(categories.map((c) => c.name.toLocaleLowerCase()));
  const own = await prisma.category.findMany({ where: { householdId: member.householdId } });

  const copy = await createFor(member, {
    title: recipe.title,
    description: recipe.description ?? "",
    servings: recipe.servings,
    prepTime: recipe.prepTime,
    cookTime: recipe.cookTime,
    categoryIds: own.filter((c) => names.has(c.name.toLocaleLowerCase())).map((c) => c.id),
    ingredients,
    steps,
  });

  revalidatePath("/recipes");
  redirect(`/recipes/${copy.id}`);
}

export async function setFavorite(id: string, favorite: boolean) {
  await requireOwnRecipe(id);
  await prisma.recipe.update({ where: { id }, data: { favorite } });
  revalidateRecipe(id);
}

// rating is 1-5, or null to clear it.
export async function setRating(id: string, rating: number | null) {
  await requireOwnRecipe(id);
  const value = rating === null ? null : Math.min(5, Math.max(1, Math.round(rating)));
  await prisma.recipe.update({ where: { id }, data: { rating: value } });
  revalidateRecipe(id);
}

export async function markCooked(id: string) {
  await requireOwnRecipe(id);
  await prisma.recipe.update({ where: { id }, data: { lastCookedAt: new Date() } });
  revalidateRecipe(id);
}

// Public recipes can be opened by anyone with the link and are listed in Explore.
export async function setPublic(id: string, isPublic: boolean) {
  await requireOwnRecipe(id);
  await prisma.recipe.update({ where: { id }, data: { isPublic } });
  revalidateRecipe(id);
  revalidatePath("/explore");
}

const NUTRITION_PROMPT = `You estimate nutrition for home-cooked recipes.
Given the ingredients and the number of servings, estimate the values for ONE serving:
energy in kcal and protein, fat and carbohydrates in grams.
Use typical values for raw ingredients; ignore items listed with no quantity unless they clearly matter (like oil).
Reply with a single JSON object only, for example: {"kcal": 450, "protein": 25, "fat": 18, "carbs": 40}`;

export async function estimateNutrition(id: string): Promise<{ nutrition: Nutrition } | { error: AiError }> {
  const { member, recipe } = await requireOwnRecipe(id);
  if (!isLlmConfigured()) return { error: "notConfigured" };
  if (await isRateLimited("ai", member.id)) return { error: "rateLimited" };

  const ingredients = await prisma.ingredient.findMany({ where: { recipeId: id } });
  const list = ingredients
    .map((i) => {
      const name = ingredientLabel(i.name, i.note);
      return i.quantity > 0 ? `- ${i.quantity} ${i.unit} ${name}` : `- ${name} (to taste)`;
    })
    .join("\n");

  try {
    const reply = await completeJson(
      [
        { role: "system", content: NUTRITION_PROMPT },
        { role: "user", content: `Recipe: ${recipe.title}\nServings: ${recipe.servings}\nIngredients:\n${list}` },
      ],
      { maxTokens: 800, waitForRateLimitMs: 10_000 }
    );
    const nutrition = parseNutrition(reply);
    if (!nutrition) return { error: "failed" };
    await prisma.recipe.update({ where: { id }, data: { nutrition } });
    revalidateRecipe(id);
    return { nutrition };
  } catch {
    return { error: "failed" };
  }
}
