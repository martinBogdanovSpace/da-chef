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
    <div className="mx-auto max-w-lg px-4 pt-8">
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">{t.recipes.newRecipe}</h1>
      <div className="mt-6">
        <RecipeForm
          onSubmit={createRecipe}
          submitLabel={t.recipes.createRecipe}
          categories={categories}
          suggestions={suggestions}
        />
      </div>
    </div>
  );
}
