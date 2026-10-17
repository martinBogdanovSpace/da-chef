import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { ExploreList } from "@/components/ExploreList";

const MAX_RECIPES = 200;

export default async function ExplorePage() {
  const user = await requireUser();
  const t = await getDictionary();
  const recipes = await prisma.recipe.findMany({
    where: { isPublic: true },
    orderBy: { updatedAt: "desc" },
    take: MAX_RECIPES,
    include: {
      ingredients: { select: { name: true } },
      categories: { select: { name: true } },
      user: { select: { name: true } },
    },
  });

  return (
    <div className="mx-auto max-w-lg px-5 pt-7 md:max-w-2xl md:px-10 md:pt-10">
      <h1 className="font-serif text-[38px] font-medium leading-tight tracking-tight text-ink">{t.sharing.exploreTitle}</h1>
      <p className="mt-1 text-sm text-muted">{t.sharing.exploreHint}</p>
      <ExploreList
        recipes={recipes.map((r) => ({
          id: r.id,
          title: r.title,
          description: r.description,
          totalTime: (r.prepTime ?? 0) + (r.cookTime ?? 0),
          servings: r.servings,
          ingredientNames: r.ingredients.map((i) => i.name),
          categoryNames: r.categories.map((c) => c.name),
          // First name only; never the email.
          author: r.user.name?.trim().split(/\s+/)[0] ?? null,
          own: r.householdId === user.householdId,
        }))}
      />
    </div>
  );
}
