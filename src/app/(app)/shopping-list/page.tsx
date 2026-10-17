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
    <div className="mx-auto max-w-lg px-5 pt-7 md:max-w-2xl md:px-10 md:pt-10">
      <LiveRefresh />
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-4xl font-medium leading-tight tracking-tight">{t.nav.shopping}</h1>
          <p className="mt-1 text-sm text-subtle">{rangeLabel}</p>
        </div>
        <div className="-mr-2.5 mt-1 flex shrink-0">
          <Link
            href={`/shopping-list?week=${prevWeek}`}
            aria-label={t.planner.prevWeek}
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-cream-200"
          >
            <ChevronLeft className="h-[22px] w-[22px]" strokeWidth={1.75} />
          </Link>
          <Link
            href={`/shopping-list?week=${nextWeek}`}
            aria-label={t.planner.nextWeek}
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-cream-200"
          >
            <ChevronRight className="h-[22px] w-[22px]" strokeWidth={1.75} />
          </Link>
        </div>
      </header>

      <ShoppingList
        items={items}
        pantry={pantry}
        rangeLabel={rangeLabel}
        prices={prices}
        priceDateLabel={priceDateLabel}
        actions={
          <form key="generate" action={generateShoppingList.bind(null, weekStartIso)} className="shrink-0">
            <PendingButton
              pendingLabel={t.shopping.generating}
              className={
                items.length === 0
                  ? "flex h-10 items-center gap-2 rounded-full bg-ember px-4 text-sm font-semibold text-cream hover:bg-ember-dark"
                  : "flex h-10 items-center gap-2 rounded-full border border-line-strong px-3.5 text-sm font-medium hover:bg-cream-200"
              }
            >
              <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
              {t.shopping.generate}
            </PendingButton>
          </form>
        }
        notes={
          skipped.length > 0 &&
          items.length > 0 && <p key="skipped" className="mt-2.5 text-xs text-subtle">{t.shopping.skipped(skipped.join(", "))}</p>
        }
        addForm={<AddShoppingItemForm key="add" weekStartIso={weekStartIso} />}
        footer={
          <form key="clear" action={clearShoppingList.bind(null, weekStartIso)} className="mt-8 border-t border-line pt-4">
            <button
              type="submit"
              className="flex h-11 items-center gap-2 text-[15px] font-medium text-danger hover:underline"
            >
              {t.shopping.clear}
            </button>
          </form>
        }
      />
    </div>
  );
}
