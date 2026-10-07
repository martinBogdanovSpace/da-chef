import Link from "next/link";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { addDays, formatWeekRange, parseWeekStartParam, weekStartParam } from "@/lib/week";
import { itemKey } from "@/lib/storeSections";
import { ShoppingList } from "@/components/ShoppingList";
import { AddShoppingItemForm } from "@/components/AddShoppingItemForm";
import { PendingButton } from "@/components/PendingButton";
import { LiveRefresh } from "@/components/LiveRefresh";
import { loadMatches } from "@/lib/prices/matcher";
import { scheduleMatching } from "@/lib/prices/matchQueue";
import { bestOffers, toNeed, type ItemPrice } from "@/lib/prices/pricing";
import { generateShoppingList, clearShoppingList } from "./actions";

export default async function ShoppingListPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const { week } = await searchParams;
  const { householdId } = await requireUser();
  const t = await getDictionary();

  const weekStart = parseWeekStartParam(week);
  const weekStartIso = weekStartParam(weekStart);
  const prevWeek = weekStartParam(addDays(weekStart, -7));
  const nextWeek = weekStartParam(addDays(weekStart, 7));
  const rangeLabel = formatWeekRange(weekStart, t.meta.intlLocale);

  const [items, pantry, planned] = await Promise.all([
    prisma.shoppingListItem.findMany({
      where: { householdId, weekStartDate: weekStart },
      orderBy: { name: "asc" },
      select: { id: true, name: true, quantity: true, unit: true, section: true, checked: true },
    }),
    prisma.pantryItem.findMany({ where: { householdId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.ingredient.findMany({
      where: { recipe: { mealPlans: { some: { householdId, weekStartDate: weekStart, isLeftover: false } } } },
      select: { name: true },
    }),
  ]);
  const remaining = items.filter((i) => !i.checked).length;

  // Store prices per item; names without a match are matched in the background.
  const matches = await loadMatches(householdId, items.map((i) => i.name));
  const prices: Record<string, ItemPrice> = {};
  let newestPrice: Date | null = null;
  for (const item of items) {
    const match = matches.get(itemKey(item.name));
    if (!match) {
      prices[item.id] = { state: "pending" };
      continue;
    }
    const need = toNeed(item.quantity, item.unit);
    // Billa only has brochure offers, so it's shown apart from the full-range shops.
    const deal = bestOffers(match.deals, need, match.gramsPerPiece).billa ?? null;
    if (match.category === null) {
      prices[item.id] = { state: "none", manual: match.manual, deal };
    } else {
      const { lidl, kaufland } = bestOffers(match.products, need, match.gramsPerPiece);
      prices[item.id] = {
        state: "matched",
        manual: match.manual,
        category: match.category,
        offers: { lidl, kaufland },
        deal,
      };
      for (const p of match.products) if (!newestPrice || p.priceDate > newestPrice) newestPrice = p.priceDate;
    }
  }
  // New names are matched in the background, and names are checked against each new Billa brochure.
  scheduleMatching(
    householdId,
    items.filter((i) => matches.get(itemKey(i.name))?.dealsStale ?? true).map((i) => i.name)
  );
  const priceDateLabel = newestPrice
    ? newestPrice.toLocaleDateString(t.meta.intlLocale, { day: "numeric", month: "short", timeZone: "UTC" })
    : null;

  // Pantry items this week's recipes call for, which the generated list leaves out.
  const pantryKeys = new Set(pantry.map((p) => p.name));
  const skipped = [...new Set(planned.map((i) => itemKey(i.name)).filter((key) => pantryKeys.has(key)))];

  return (
    <div className="mx-auto max-w-lg px-4 pt-8">
      <LiveRefresh />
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
        <p className="text-sm font-semibold text-ink-soft">{rangeLabel}</p>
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
          <PendingButton
            pendingLabel={t.shopping.generating}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-forest py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-forest-dark"
          >
            <RefreshCw className="h-4 w-4" />
            {t.shopping.generate}
          </PendingButton>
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

      {skipped.length > 0 && items.length > 0 && (
        <p className="mt-2 text-xs text-subtle">{t.shopping.skipped(skipped.join(", "))}</p>
      )}

      <div className="mt-4">
        <AddShoppingItemForm weekStartIso={weekStartIso} />
      </div>

      <ShoppingList
        items={items}
        pantry={pantry}
        rangeLabel={rangeLabel}
        prices={prices}
        priceDateLabel={priceDateLabel}
      />
    </div>
  );
}
