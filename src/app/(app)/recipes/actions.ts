"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export type RecipeFormValues = {
  title: string;
  description: string;
  servings: number;
  prepTime: number | null;
  cookTime: number | null;
  ingredients: { name: string; quantity: number; unit: string }[];
  steps: { instruction: string }[];
};

async function requireUserId() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Not authenticated");
  return session.user.id;
}

export async function createRecipe(values: RecipeFormValues) {
  const userId = await requireUserId();

  const recipe = await prisma.recipe.create({
    data: {
      userId,
      title: values.title,
      description: values.description || null,
      servings: values.servings,
      prepTime: values.prepTime,
      cookTime: values.cookTime,
      ingredients: {
        create: values.ingredients.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          unit: i.unit,
        })),
      },
      steps: {
        create: values.steps.map((s, index) => ({
          order: index,
          instruction: s.instruction,
        })),
      },
    },
  });

  revalidatePath("/recipes");
  redirect(`/recipes/${recipe.id}`);
}

export async function updateRecipe(id: string, values: RecipeFormValues) {
  const userId = await requireUserId();

  const existing = await prisma.recipe.findUnique({ where: { id } });
  if (!existing || existing.userId !== userId) {
    throw new Error("Recipe not found");
  }

  await prisma.$transaction([
    prisma.ingredient.deleteMany({ where: { recipeId: id } }),
    prisma.step.deleteMany({ where: { recipeId: id } }),
    prisma.recipe.update({
      where: { id },
      data: {
        title: values.title,
        description: values.description || null,
        servings: values.servings,
        prepTime: values.prepTime,
        cookTime: values.cookTime,
        ingredients: {
          create: values.ingredients.map((i) => ({
            name: i.name,
            quantity: i.quantity,
            unit: i.unit,
          })),
        },
        steps: {
          create: values.steps.map((s, index) => ({
            order: index,
            instruction: s.instruction,
          })),
        },
      },
    }),
  ]);

  revalidatePath("/recipes");
  revalidatePath(`/recipes/${id}`);
  redirect(`/recipes/${id}`);
}

export async function deleteRecipe(id: string) {
  const userId = await requireUserId();

  const existing = await prisma.recipe.findUnique({ where: { id } });
  if (!existing || existing.userId !== userId) {
    throw new Error("Recipe not found");
  }

  await prisma.recipe.delete({ where: { id } });
  revalidatePath("/recipes");
  redirect("/recipes");
}
