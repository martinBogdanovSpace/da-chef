import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChefHat, Clock, Users } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getOptionalMember } from "@/lib/session";
import { getDictionary } from "@/lib/i18n/server";
import { ScaledIngredients } from "@/components/ScaledIngredients";
import { SaveRecipeButton } from "@/components/SaveRecipeButton";

function loadPublicRecipe(id: string) {
  return prisma.recipe.findFirst({
    where: { id, isPublic: true },
    include: {
      ingredients: true,
      steps: { orderBy: { order: "asc" } },
      categories: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, name: true } },
      user: { select: { name: true } },
    },
  });
}

// Gives shared links a proper title and description in Viber/WhatsApp previews.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const recipe = await prisma.recipe.findFirst({
    where: { id, isPublic: true },
    select: { title: true, description: true },
  });
  if (!recipe) return { title: "da chef" };
  return { title: `${recipe.title} · da chef`, description: recipe.description ?? undefined };
}

export default async function PublicRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [recipe, member, t] = await Promise.all([loadPublicRecipe(id), getOptionalMember(), getDictionary()]);
  if (!recipe) notFound();

  const own = member?.householdId === recipe.householdId;
  // Only the first name is shown publicly; never the email.
  const author = recipe.user.name?.trim().split(/\s+/)[0];

  return (
    <main className="min-h-screen bg-cream">
      <div className="mx-auto max-w-lg px-4 pb-12 pt-6">
        <Link href={member ? "/explore" : "/login"} className="flex w-fit items-center gap-2 text-ink">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-ember text-cream">
            <ChefHat className="h-4 w-4" />
          </span>
          <span className="font-serif text-lg font-semibold">da chef</span>
        </Link>

        <header className="relative mt-4 overflow-hidden rounded-3xl bg-ember px-6 pb-6 pt-7 text-cream">
          <span
            aria-hidden
            className="pointer-events-none absolute -right-6 -top-10 select-none font-serif text-[9rem] font-semibold leading-none text-cream/[0.07]"
          >
            {recipe.title.trim().charAt(0).toUpperCase()}
          </span>
          <h1 className="relative font-serif text-3xl font-semibold leading-tight tracking-tight">{recipe.title}</h1>
          {author && <p className="relative mt-1 text-sm text-cream/70">{t.sharing.by(author)}</p>}
          {recipe.description && (
            <p className="relative mt-2 text-sm leading-relaxed text-cream/80">{recipe.description}</p>
          )}
          <div className="relative mt-5 flex flex-wrap gap-2 text-sm font-medium">
            <span className="flex items-center gap-1.5 rounded-full bg-cream/12 px-3 py-1">
              <Users className="h-4 w-4 text-cream/70" />
              {t.recipes.servings(recipe.servings)}
            </span>
            {recipe.prepTime != null && (
              <span className="flex items-center gap-1.5 rounded-full bg-cream/12 px-3 py-1">
                <Clock className="h-4 w-4 text-cream/70" />
                {t.recipes.prep(recipe.prepTime)}
              </span>
            )}
            {recipe.cookTime != null && (
              <span className="flex items-center gap-1.5 rounded-full bg-cream/12 px-3 py-1">
                <Clock className="h-4 w-4 text-cream/70" />
                {t.recipes.cook(recipe.cookTime)}
              </span>
            )}
          </div>
          {recipe.categories.length > 0 && (
            <ul className="relative mt-3 flex flex-wrap gap-1.5">
              {recipe.categories.map((category) => (
                <li
                  key={category.id}
                  className="rounded-full border border-cream/25 px-2.5 py-0.5 text-xs font-medium text-cream/85"
                >
                  {category.name}
                </li>
              ))}
            </ul>
          )}
        </header>

        <div className="mt-4">
          {own ? (
            <Link
              href={`/recipes/${recipe.id}`}
              className="block w-full rounded-xl border border-ember py-3 text-center text-base font-semibold text-ember hover:bg-ember-50"
            >
              {t.sharing.openMine}
            </Link>
          ) : member ? (
            <SaveRecipeButton id={recipe.id} />
          ) : (
            <Link
              href={`/login?next=${encodeURIComponent(`/r/${recipe.id}`)}`}
              className="block w-full rounded-xl bg-ember py-3 text-center text-base font-semibold text-cream hover:bg-ember-dark"
            >
              {t.sharing.loginToSave}
            </Link>
          )}
        </div>

        <h2 className="mt-8 font-serif text-[28px] font-medium">{t.recipes.ingredients}</h2>
        <ScaledIngredients
          servings={recipe.servings}
          ingredients={recipe.ingredients.map(({ id, name, quantity, unit, note }) => ({ id, name, quantity, unit, note }))}
        />

        <h2 className="mt-8 font-serif text-xl font-semibold text-ink">{t.recipes.steps}</h2>
        <ol className="mt-3 space-y-5">
          {recipe.steps.map((step, index) => (
            <li key={step.id} className="flex gap-4">
              <span className="w-7 shrink-0 text-right font-serif text-2xl font-semibold leading-none text-chef">
                {index + 1}
              </span>
              <p className="pt-0.5 text-[15px] leading-relaxed text-ink-soft">{step.instruction}</p>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
