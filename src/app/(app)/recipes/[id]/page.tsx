import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Clock, Pencil, Users } from "lucide-react";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { DeleteRecipeButton } from "@/components/DeleteRecipeButton";

export default async function RecipeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const t = await getDictionary();
  const recipe = await prisma.recipe.findUnique({
    where: { id },
    include: { ingredients: true, steps: { orderBy: { order: "asc" } } },
  });

  if (!recipe || recipe.userId !== user.id) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-lg px-4 pt-6">
      <div className="flex items-center justify-between">
        <Link
          href="/recipes"
          className="-ml-1 flex items-center gap-0.5 rounded-lg py-1 pr-2 text-sm font-medium text-muted hover:text-ink"
        >
          <ChevronLeft className="h-4 w-4" />
          {t.recipes.back}
        </Link>
        <div className="flex gap-2">
          <Link
            href={`/recipes/${recipe.id}/edit`}
            className="flex items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 py-1.5 text-sm font-medium text-ink-soft hover:bg-cream-200"
          >
            <Pencil className="h-4 w-4" />
            {t.recipes.edit}
          </Link>
          <DeleteRecipeButton id={recipe.id} />
        </div>
      </div>

      <header className="relative mt-4 overflow-hidden rounded-3xl bg-forest px-6 pb-6 pt-7 text-cream">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-6 -top-10 select-none font-serif text-[9rem] font-semibold leading-none text-cream/[0.07]"
        >
          {recipe.title.trim().charAt(0).toUpperCase()}
        </span>
        <h1 className="relative font-serif text-3xl font-semibold leading-tight tracking-tight">
          {recipe.title}
        </h1>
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
      </header>

      <h2 className="mt-8 font-serif text-xl font-semibold text-ink">{t.recipes.ingredients}</h2>
      <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {recipe.ingredients.map((ingredient) => (
          <li key={ingredient.id} className="flex items-baseline justify-between gap-4 px-4 py-3 text-[15px]">
            <span className="text-ink">{ingredient.name}</span>
            {ingredient.quantity > 0 && (
              <span className="shrink-0 font-medium tabular-nums text-terracotta-dark">
                {ingredient.quantity} {ingredient.unit}
              </span>
            )}
          </li>
        ))}
      </ul>

      <h2 className="mt-8 font-serif text-xl font-semibold text-ink">{t.recipes.steps}</h2>
      <ol className="mt-3 space-y-5 pb-4">
        {recipe.steps.map((step, index) => (
          <li key={step.id} className="flex gap-4">
            <span className="w-7 shrink-0 text-right font-serif text-2xl font-semibold leading-none text-terracotta">
              {index + 1}
            </span>
            <p className="pt-0.5 text-[15px] leading-relaxed text-ink-soft">{step.instruction}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
