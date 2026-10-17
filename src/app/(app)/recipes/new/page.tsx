import { RecipeForm } from "@/components/RecipeForm";
import { requireUser } from "@/lib/session";
import { getDictionary } from "@/lib/i18n/server";
import { getRecipeSuggestions } from "@/lib/recipeSuggestions";
import { getCategories } from "@/lib/categories";
import { createRecipe } from "../actions";

export default async function NewRecipePage() {
  const user = await requireUser();
  const t = await getDictionary();
  const [suggestions, categories] = await Promise.all([
    getRecipeSuggestions(user.householdId, t),
    getCategories(user.householdId),
  ]);

  return (
    <div className="mx-auto max-w-lg px-5 md:max-w-2xl md:px-10">
      <div>
        <RecipeForm
          onSubmit={createRecipe}
          heading={t.recipes.newRecipe}
          submitLabel={t.recipes.createRecipe}
          categories={categories}
          suggestions={suggestions}
        />
      </div>
    </div>
  );
}
