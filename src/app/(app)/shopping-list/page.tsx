import Link from "next/link";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { addDays, formatWeekRange, parseWeekStartParam, weekStartParam } from "@/lib/week";
import { ShoppingListItemRow } from "@/components/ShoppingListItemRow";
import { AddShoppingItemForm } from "@/components/AddShoppingItemForm";
import { generateShoppingList, clearShoppingList } from "./actions";

export default async function ShoppingListPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const { week } = await searchParams;
  const { id: userId } = await requireUser();
  const t = await getDictionary();

  const weekStart = parseWeekStartParam(week);
  const weekStartIso = weekStartParam(weekStart);
  const prevWeek = weekStartParam(addDays(weekStart, -7));
  const nextWeek = weekStartParam(addDays(weekStart, 7));

  const items = await prisma.shoppingListItem.findMany({
    where: { userId, weekStartDate: weekStart },
    orderBy: [{ checked: "asc" }, { name: "asc" }],
  });
  const remaining = items.filter((i) => !i.checked).length;

  return (
    <div className="mx-auto max-w-lg px-4 pt-8">
      <div className="flex items-baseline justify-between">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">{t.shopping.title}</h1>
        {items.length > 0 && (
          <p className="shrink-0 text-sm font-medium text-muted">
            {t.shopping.remaining(remaining, items.length)}
          </p>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between rounded-xl border border-line bg-surface p-1 shadow-sm">
        <Link
          href={`/shopping-list?week=${prevWeek}`}
          aria-label={t.planner.prevWeek}
          className="rounded-lg p-2 text-muted hover:bg-cream-200"
        >
          <ChevronLeft className="h-5 w-5" />
        </Link>
        <p className="text-sm font-semibold text-ink-soft">{formatWeekRange(weekStart, t.meta.intlLocale)}</p>
        <Link
          href={`/shopping-list?week=${nextWeek}`}
          aria-label={t.planner.nextWeek}
          className="rounded-lg p-2 text-muted hover:bg-cream-200"
        >
          <ChevronRight className="h-5 w-5" />
        </Link>
      </div>

      <div className="mt-4 flex gap-2">
        <form action={generateShoppingList.bind(null, weekStartIso)} className="flex-1">
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-forest-dark"
          >
            <RefreshCw className="h-4 w-4" />
            {t.shopping.generate}
          </button>
        </form>
        {items.length > 0 && (
          <form action={clearShoppingList.bind(null, weekStartIso)}>
            <button
              type="submit"
              className="rounded-xl border border-line-strong bg-surface px-4 py-2.5 text-sm font-medium text-ink-soft hover:bg-cream"
            >
              {t.shopping.clear}
            </button>
          </form>
        )}
      </div>

      <div className="mt-4">
        <AddShoppingItemForm weekStartIso={weekStartIso} />
      </div>

      {items.length === 0 ? (
        <p className="mt-10 text-center text-sm text-muted">{t.shopping.empty}</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {items.map((item) => (
            <ShoppingListItemRow
              key={item.id}
              id={item.id}
              name={item.name}
              quantity={item.quantity}
              unit={item.unit}
              checked={item.checked}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
