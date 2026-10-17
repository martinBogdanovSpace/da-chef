import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { itemKey } from "@/lib/storeSections";
import { IngredientManager, type IngredientRow } from "@/components/IngredientManager";

export default async function IngredientsPage() {
  const user = await requireUser();
  const t = await getDictionary();
  const [ingredients, aliases] = await Promise.all([
    prisma.ingredient.findMany({
      where: { recipe: { householdId: user.householdId } },
      select: { name: true, recipeId: true },
    }),
    prisma.ingredientAlias.findMany({ where: { householdId: user.householdId } }),
  ]);

  // One row per name in use, with the recipes using it and the old names it replaces.
  const rows = new Map<string, { name: string; recipes: Set<string>; aliases: string[] }>();
  for (const i of ingredients) {
    const key = itemKey(i.name);
    const row = rows.get(key) ?? { name: i.name.trim(), recipes: new Set<string>(), aliases: [] };
    row.recipes.add(i.recipeId);
    rows.set(key, row);
  }
  for (const a of aliases) {
    if (a.alias !== itemKey(a.name)) rows.get(itemKey(a.name))?.aliases.push(a.alias);
  }
  const list: IngredientRow[] = [...rows.values()]
    .map((r) => ({ name: r.name, recipeCount: r.recipes.size, aliases: r.aliases.sort() }))
    .sort((a, b) => a.name.localeCompare(b.name, t.meta.intlLocale));

  return (
    <div className="mx-auto max-w-lg px-5 pt-5 md:max-w-2xl md:px-10 md:pt-8">
      <Link
        href="/profile"
        className="-ml-1 flex w-fit items-center gap-0.5 rounded-lg py-1 pr-2 text-sm font-medium text-muted hover:text-ink"
      >
        <ChevronLeft className="h-4 w-4" />
        {t.ingredients.back}
      </Link>
      <h1 className="mt-3 font-serif text-[38px] font-medium leading-tight tracking-tight text-ink">{t.ingredients.title}</h1>
      <p className="mt-1 text-sm text-muted">{t.ingredients.hint}</p>
      <IngredientManager ingredients={list} />
    </div>
  );
}
