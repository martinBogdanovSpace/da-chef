import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { CategoryManager } from "@/components/CategoryManager";

export default async function CategoriesPage() {
  const user = await requireUser();
  const t = await getDictionary();
  const categories = await prisma.category.findMany({
    where: { householdId: user.householdId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, isBreakfast: true, _count: { select: { recipes: true } } },
  });

  return (
    <div className="mx-auto max-w-lg px-5 pt-5 md:max-w-2xl md:px-10 md:pt-8">
      <Link
        href="/profile"
        className="-ml-1 flex w-fit items-center gap-0.5 rounded-lg py-1 pr-2 text-sm font-medium text-muted hover:text-ink"
      >
        <ChevronLeft className="h-4 w-4" />
        {t.categories.back}
      </Link>
      <h1 className="mt-3 font-serif text-[38px] font-medium leading-tight tracking-tight text-ink">{t.categories.title}</h1>
      <p className="mt-1 text-sm text-muted">{t.categories.hint}</p>
      <CategoryManager
        initialCategories={categories.map((c) => ({
          id: c.id,
          name: c.name,
          isBreakfast: c.isBreakfast,
          recipeCount: c._count.recipes,
        }))}
      />
    </div>
  );
}
