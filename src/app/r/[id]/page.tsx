import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOptionalMember } from "@/lib/session";
import { getDictionary } from "@/lib/i18n/server";
import { ScaledIngredients } from "@/components/ScaledIngredients";
import { SaveRecipeButton } from "@/components/SaveRecipeButton";
import { RecipeSections } from "@/components/RecipeSections";
import { Logo } from "@/components/Logo";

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

  const stats = [
    recipe.prepTime != null && { label: t.recipes.prepLabel, value: t.recipes.totalTime(recipe.prepTime) },
    recipe.cookTime != null && { label: t.recipes.cookLabel, value: t.recipes.totalTime(recipe.cookTime) },
    { label: t.recipes.servingsLabel, value: String(recipe.servings) },
  ].filter((s): s is { label: string; value: string } => Boolean(s));

  return (
    <main className="min-h-screen bg-cream">
      <div className="mx-auto max-w-lg px-5 pb-16 pt-5 md:max-w-[1120px] md:px-10 md:pt-8">
        <Link href={member ? "/explore" : "/login"} className="inline-flex">
          <Logo />
        </Link>

        <header className="mt-8 md:flex md:items-start md:gap-14">
          <div className="min-w-0 md:flex-1">
            {recipe.categories.length > 0 && (
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ember">
                {recipe.categories.map((c) => c.name).join(" · ")}
              </p>
            )}
            <h1 className="mt-2.5 font-serif text-5xl font-medium leading-[1.02] tracking-tight md:text-[64px]">
              {recipe.title}
            </h1>
            {author && <p className="mt-2 text-sm text-subtle">{t.sharing.by(author)}</p>}
            {recipe.description && (
              <p className="mt-3.5 max-w-[620px] font-serif text-lg italic leading-relaxed text-muted md:text-[21px]">
                {recipe.description}
              </p>
            )}
          </div>
          <div className="mt-5 md:mt-8 md:w-72 md:shrink-0">
            {own ? (
              <Link
                href={`/recipes/${recipe.id}`}
                className="flex h-[52px] w-full items-center justify-center rounded-[14px] border border-line-strong text-base font-semibold hover:bg-cream-200"
              >
                {t.sharing.openMine}
              </Link>
            ) : member ? (
              <SaveRecipeButton id={recipe.id} />
            ) : (
              <Link
                href={`/login?next=${encodeURIComponent(`/r/${recipe.id}`)}`}
                className="flex h-[52px] w-full items-center justify-center rounded-[14px] bg-ember text-base font-semibold text-cream hover:bg-ember-dark"
              >
                {t.sharing.loginToSave}
              </Link>
            )}
          </div>
        </header>

        <dl className="mt-6 grid grid-cols-3 border-y border-line-strong/70 py-4 md:mt-8">
          {stats.map((stat, index) => (
            <div key={stat.label} className={`flex flex-col gap-1 ${index > 0 ? "border-l border-line-strong/70 pl-4" : ""}`}>
              <dt className="text-xs tracking-wide text-subtle">{stat.label}</dt>
              <dd className="font-serif text-2xl font-medium">{stat.value}</dd>
            </div>
          ))}
        </dl>

        <RecipeSections
          ingredientCount={recipe.ingredients.length}
          ingredients={
            <ScaledIngredients
              servings={recipe.servings}
              ingredients={recipe.ingredients.map(({ id, name, quantity, unit, note }) => ({ id, name, quantity, unit, note }))}
            />
          }
          method={
            <ol className="mt-6 flex flex-col gap-[22px] md:mt-5">
              {recipe.steps.map((step, index) => (
                <li key={step.id} className="grid grid-cols-[38px_minmax(0,1fr)] gap-3 md:grid-cols-[48px_minmax(0,1fr)]">
                  <span aria-hidden="true" className="font-serif text-[32px] font-medium leading-none text-chef md:text-[38px]">
                    {index + 1}
                  </span>
                  <p className="text-[17px] leading-relaxed md:text-lg">{step.instruction}</p>
                </li>
              ))}
            </ol>
          }
        />
      </div>
    </main>
  );
}
