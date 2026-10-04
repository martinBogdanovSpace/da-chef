import { RecipeForm } from "@/components/RecipeForm";
import { getDictionary } from "@/lib/i18n/server";
import { createRecipe } from "../actions";

export default async function NewRecipePage() {
  const t = await getDictionary();

  return (
    <div className="mx-auto max-w-lg px-4 pt-8">
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">{t.recipes.newRecipe}</h1>
      <div className="mt-6">
        <RecipeForm onSubmit={createRecipe} submitLabel={t.recipes.createRecipe} />
      </div>
    </div>
  );
}
