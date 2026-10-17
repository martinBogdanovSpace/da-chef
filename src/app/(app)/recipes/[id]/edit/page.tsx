import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { getRecipeSuggestions } from "@/lib/recipeSuggestions";
import { getCategories } from "@/lib/categories";
import { RecipeForm } from "@/components/RecipeForm";
import { DeleteRecipeButton } from "@/components/DeleteRecipeButton";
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
    <div className="mx-auto max-w-lg px-5 md:max-w-2xl md:px-10">
      <div>
        <RecipeForm
          initialValues={initialValues}
          onSubmit={updateRecipe.bind(null, id)}
          heading={t.form.editHeading}
          submitLabel={t.recipes.saveChanges}
          categories={categories}
          suggestions={suggestions}
          footer={<DeleteRecipeButton id={id} title={recipe.title} variant="text" />}
        />
      </div>
    </div>
  );
}
