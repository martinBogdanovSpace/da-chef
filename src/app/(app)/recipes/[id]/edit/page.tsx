import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { getRecipeSuggestions } from "@/lib/recipeSuggestions";
import { getCategories } from "@/lib/categories";
import { RecipeForm } from "@/components/RecipeForm";
import { updateRecipe, type RecipeFormValues } from "../../actions";

export default async function EditRecipePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const recipe = await prisma.recipe.findUnique({
    where: { id },
    include: {
      ingredients: true,
      steps: { orderBy: { order: "asc" } },
      categories: { select: { id: true } },
    },
  });

  if (!recipe || recipe.householdId !== user.householdId) {
    notFound();
  }

  const initialValues: RecipeFormValues = {
    title: recipe.title,
    description: recipe.description ?? "",
    servings: recipe.servings,
    prepTime: recipe.prepTime,
    cookTime: recipe.cookTime,
    categoryIds: recipe.categories.map((c) => c.id),
    ingredients: recipe.ingredients.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      unit: i.unit,
      note: i.note,
    })),
    steps: recipe.steps.map((s) => ({ instruction: s.instruction })),
  };

  const t = await getDictionary();
  const [suggestions, categories] = await Promise.all([
    getRecipeSuggestions(user.householdId, t),
    getCategories(user.householdId),
  ]);

  return (
    <div className="mx-auto max-w-lg px-4 pt-8">
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">{t.recipes.editRecipe}</h1>
      <div className="mt-6">
        <RecipeForm
          initialValues={initialValues}
          onSubmit={updateRecipe.bind(null, id)}
          submitLabel={t.recipes.saveChanges}
          categories={categories}
          suggestions={suggestions}
        />
      </div>
    </div>
  );
}
