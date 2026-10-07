"use client";

import { useEffect, useState, useTransition } from "react";
import { Ban, Check, ListChecks, LoaderCircle, RefreshCw, Tag } from "lucide-react";
import {
  getCategoryProducts,
  getProductPicker,
  rematchIngredient,
  setIngredientNotSold,
  setIngredientProducts,
  type ProductPicker as PickerData,
} from "@/app/(app)/shopping-list/actions";
import { useT } from "@/lib/i18n/client";
import {
  CHAIN_NAMES,
  FULL_CHAINS,
  currentPrice,
  formatEuro,
  formatPack,
  formatUnitPrice,
  listTotals,
  unitPrice,
  type FullChain,
  type ItemPrice,
  type Offer,
  type PricedProduct,
} from "@/lib/prices/pricing";

// The chain where the item costs less: by the cost of the needed amount when both are known,
// otherwise per kg / litre / piece.
function cheaperChain(offers: Partial<Record<FullChain, Offer>>): FullChain | null {
  const [a, b] = [offers.lidl, offers.kaufland];
  if (!a || !b) return null;
  if (a.cost !== null && b.cost !== null) return a.cost <= b.cost ? "lidl" : "kaufland";
  const ua = unitPrice(a.product);
  const ub = unitPrice(b.product);
  if (ua && ub && ua.unit === ub.unit) return ua.price <= ub.price ? "lidl" : "kaufland";
  return currentPrice(a.product) <= currentPrice(b.product) ? "lidl" : "kaufland";
}

// "0,35 €/кг" when sold by weight, "2,49 € (10 бр)" for a pack, so different pack sizes
// aren't mistaken for a cheaper price.
function shortPrice(p: PricedProduct, locale: string) {
  const price = formatEuro(currentPrice(p), locale);
  if (p.packUnit === "kg") return `${price}/${locale.startsWith("bg") ? "кг" : "kg"}`;
  const pack = formatPack(p, locale);
  return pack ? `${price} (${pack})` : price;
}

// The small line under an item in the list: what the needed amount costs at each shop
// ("Lidl 0,92 € · Kaufland 1,00 €"), or the shelf price when there's no amount to price.
export function PriceLine({ price }: { price: ItemPrice | undefined }) {
  const t = useT();
  const locale = t.meta.intlLocale;
  if (!price) return null;
  if (price.state === "pending") {
    return <span className="block text-xs text-faint">{t.shopping.prices.searching}</span>;
  }
  const offers = price.state === "matched" ? price.offers : {};
  const cheaper = cheaperChain(offers);
  const parts = FULL_CHAINS.filter((c) => offers[c]);
  const deal = price.deal;
  if (parts.length === 0 && !deal) return null;
  return (
    <span className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-subtle">
      {parts.map((chain) => {
        const offer = offers[chain]!;
        return (
          <span key={chain} className={chain === cheaper ? "font-semibold text-forest" : ""}>
            {CHAIN_NAMES[chain]}{" "}
            {offer.cost !== null ? formatEuro(offer.cost, locale) : shortPrice(offer.product, locale)}
          </span>
        );
      })}
      {deal && (
        <span className="flex items-center gap-0.5 font-semibold text-terracotta-dark">
          <Tag className="h-3 w-3" />
          {CHAIN_NAMES.billa} {deal.cost !== null ? formatEuro(deal.cost, locale) : shortPrice(deal.product, locale)}
        </span>
      )}
    </span>
  );
}

// "ср, 14.10" for the last day of an offer.
function offerEnd(date: Date | null | undefined, locale: string): string | null {
  if (!date) return null;
  return new Date(date).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "numeric", timeZone: "UTC" });
}

// This week's Billa brochure offer for the item.
function DealCard({ offer }: { offer: Offer }) {
  const t = useT();
  const locale = t.meta.intlLocale;
  const product = offer.product;
  const until = offerEnd(product.validTo, locale);
  return (
    <div className="mt-2 rounded-xl border border-terracotta/40 bg-terracotta-50 px-3 py-2.5">
      <p className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-terracotta-dark">
        <span className="flex items-center gap-1">
          <Tag className="h-3.5 w-3.5" />
          {t.shopping.prices.billaOffer}
        </span>
        {until && <span className="normal-case tracking-normal">{t.shopping.prices.offerUntil(until)}</span>}
      </p>
      <p className="mt-0.5 line-clamp-2 text-sm text-ink">{product.name}</p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
        <span className="font-serif text-lg font-semibold text-ink">
          {formatEuro(offer.cost ?? currentPrice(product), locale)}
        </span>
        {product.cardOnly && (
          <span className="rounded bg-surface px-1 text-[11px] font-semibold text-terracotta-dark">
            {t.shopping.prices.cardOnly}
          </span>
        )}
      </p>
      {offer.cost !== null && <p className="text-xs text-ink-soft">{costBreakdown(offer, locale)}</p>}
      <p className="text-xs text-subtle">
        {[formatPack(product, locale), formatUnitPrice(product, locale)].filter(Boolean).join(" · ")}
        {product.promoPrice !== null && product.price > product.promoPrice && (
          <span className="line-through"> {formatEuro(product.price, locale)}</span>
        )}
      </p>
      {product.offerNote && <p className="mt-0.5 text-xs text-subtle">{product.offerNote}</p>}
    </div>
  );
}

// How the cost was worked out: "2 × 0,46 €" for packs, "0,5 кг × 4,34 €/кг" by weight.
function costBreakdown(offer: Offer, locale: string): string | null {
  if (offer.cost === null) return null;
  const p = offer.product;
  if (p.packUnit === "kg") {
    const kg = offer.cost / currentPrice(p);
    const n = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(kg);
    return `${n} ${locale.startsWith("bg") ? "кг" : "kg"} × ${formatEuro(currentPrice(p), locale)}`;
  }
  return `${offer.packs ?? 1} × ${formatEuro(currentPrice(p), locale)}`;
}

function OfferCard({ chain, offer, cheapest }: { chain: FullChain; offer?: Offer; cheapest: boolean }) {
  const t = useT();
  const locale = t.meta.intlLocale;
  const product = offer?.product;
  return (
    <div
      className={`rounded-xl border px-3 py-2.5 ${cheapest ? "border-forest bg-forest-50" : "border-line bg-surface"}`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-subtle">{CHAIN_NAMES[chain]}</p>
      {offer && product ? (
        <>
          <p className="mt-0.5 line-clamp-2 text-sm text-ink">{product.name}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
            <span className="font-serif text-lg font-semibold text-ink">
              {formatEuro(offer.cost ?? currentPrice(product), locale)}
            </span>
            {product.promoPrice !== null && (
              <span className="rounded bg-terracotta-50 px-1 text-[11px] font-semibold text-terracotta-dark">
                {t.shopping.prices.promo}
              </span>
            )}
          </p>
          {offer.cost !== null && <p className="text-xs text-ink-soft">{costBreakdown(offer, locale)}</p>}
          <p className="text-xs text-subtle">
            {[formatPack(product, locale), formatUnitPrice(product, locale)].filter(Boolean).join(" · ")}
            {product.promoPrice !== null && (
              <span className="line-through"> {formatEuro(product.price, locale)}</span>
            )}
          </p>
        </>
      ) : (
        <p className="mt-0.5 text-sm text-faint">—</p>
      )}
    </div>
  );
}

// The "in the shops" part of an item's sheet: the cheapest fitting product of each chain,
// plus choosing products by hand, marking it as not sold, or searching again.
export function StoreOffers({ itemName, price }: { itemName: string; price: ItemPrice | undefined }) {
  const t = useT();
  const [picking, setPicking] = useState(false);
  const [isPending, startTransition] = useTransition();

  if (picking) return <ProductPicker itemName={itemName} onDone={() => setPicking(false)} />;

  const offers = price?.state === "matched" ? price.offers : {};
  const hasOffers = FULL_CHAINS.some((c) => offers[c]);
  const deal = price && price.state !== "pending" ? price.deal : null;
  const cheaper = cheaperChain(offers);

  return (
    <section className="mb-5">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-subtle">{t.shopping.prices.inStores}</p>
        {price && price.state !== "pending" && price.manual && (
          <span className="text-[11px] font-medium text-forest">{t.shopping.prices.chosenByYou}</span>
        )}
      </div>
      {!price || price.state === "pending" ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-muted">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          {t.shopping.prices.searching}
        </p>
      ) : price.state === "none" ? (
        <p className="mt-2 text-sm text-muted">{t.shopping.prices.notInData}</p>
      ) : hasOffers ? (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {FULL_CHAINS.map((chain) => (
            <OfferCard key={chain} chain={chain} offer={offers[chain]} cheapest={chain === cheaper} />
          ))}
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted">{t.shopping.prices.noFit}</p>
      )}
      {deal && <DealCard offer={deal} />}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1.5 text-xs font-semibold text-ink-soft hover:bg-cream"
        >
          <ListChecks className="h-3.5 w-3.5" />
          {t.shopping.prices.choose}
        </button>
        {price?.state !== "none" && (
          <button
            type="button"
            disabled={isPending}
            onClick={() => startTransition(() => setIngredientNotSold(itemName))}
            className="flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1.5 text-xs font-semibold text-ink-soft hover:bg-cream disabled:opacity-50"
          >
            <Ban className="h-3.5 w-3.5" />
            {t.shopping.prices.notSold}
          </button>
        )}
        <button
          type="button"
          disabled={isPending}
          onClick={() => startTransition(() => rematchIngredient(itemName))}
          className="flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1.5 text-xs font-semibold text-ink-soft hover:bg-cream disabled:opacity-50"
        >
          {isPending ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          {isPending ? t.shopping.prices.rematching : t.shopping.prices.rematch}
        </button>
      </div>
    </section>
  );
}

// Choose the product type and tick the products that will do for this ingredient.
function ProductPicker({ itemName, onDone }: { itemName: string; onDone: () => void }) {
  const t = useT();
  const locale = t.meta.intlLocale;
  const [data, setData] = useState<PickerData | null>(null);
  const [category, setCategory] = useState<number | null>(null);
  const [products, setProducts] = useState<PricedProduct[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, startLoading] = useTransition();
  const [saving, startSaving] = useTransition();

  useEffect(() => {
    let cancelled = false;
    getProductPicker(itemName).then((picker) => {
      if (cancelled) return;
      setData(picker);
      setCategory(picker.category);
      setProducts(picker.products);
      setSelected(new Set(picker.selectedIds));
    });
    return () => {
      cancelled = true;
    };
  }, [itemName]);

  function changeCategory(code: number) {
    setCategory(code);
    setSelected(new Set());
    startLoading(async () => setProducts(await getCategoryProducts(code)));
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (!data) {
    return (
      <p className="mb-5 flex items-center gap-2 text-sm text-muted">
        <LoaderCircle className="h-4 w-4 animate-spin" />
      </p>
    );
  }

  return (
    <section className="mb-5">
      <label className="flex items-center justify-between gap-3 text-sm font-medium text-ink-soft">
        {t.shopping.prices.productType}
        <select
          value={category ?? ""}
          onChange={(e) => changeCategory(Number(e.target.value))}
          className="min-w-0 max-w-[60%] rounded-lg border border-line-strong bg-surface px-2 py-1.5 text-sm text-ink-soft focus:border-forest focus:outline-none"
        >
          {category === null && <option value="">—</option>}
          {data.categories.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-2 text-xs text-subtle">{t.shopping.prices.chooseHint}</p>

      {category !== null && (
        <div className={`mt-3 max-h-[40vh] space-y-3 overflow-y-auto ${loading ? "opacity-50" : ""}`}>
          {products.length === 0 && <p className="text-sm text-muted">{t.shopping.prices.noProducts}</p>}
          {FULL_CHAINS.map((chain) => {
            const list = products.filter((p) => p.chain === chain);
            if (list.length === 0) return null;
            return (
              <div key={chain}>
                <p className="text-xs font-semibold uppercase tracking-wide text-subtle">{CHAIN_NAMES[chain]}</p>
                <ul className="mt-1 divide-y divide-line rounded-xl border border-line">
                  {list.map((p) => (
                    <li key={p.id}>
                      <label className="flex cursor-pointer items-center gap-3 px-3 py-2">
                        <input
                          type="checkbox"
                          checked={selected.has(p.id)}
                          onChange={() => toggle(p.id)}
                          className="h-4 w-4 shrink-0 accent-forest"
                        />
                        <span className="min-w-0 flex-1 text-sm text-ink">{p.name}</span>
                        <span className="shrink-0 text-right text-xs tabular-nums text-subtle">
                          <span className="block font-semibold text-ink-soft">{formatEuro(currentPrice(p), locale)}</span>
                          {formatUnitPrice(p, locale) ?? formatPack(p, locale)}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={onDone}
          className="flex-1 rounded-xl border border-line-strong py-2.5 text-sm font-semibold text-ink-soft hover:bg-cream"
        >
          {t.common.cancel}
        </button>
        <button
          type="button"
          disabled={saving || category === null}
          onClick={() =>
            startSaving(async () => {
              await setIngredientProducts(itemName, category!, [...selected]);
              onDone();
            })
          }
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-forest py-2.5 text-sm font-semibold text-cream hover:bg-forest-dark disabled:opacity-50"
        >
          <Check className="h-4 w-4" />
          {t.shopping.prices.save}
        </button>
      </div>
    </section>
  );
}

// The estimated bill for what's left to buy: per shop, and buying each item where it's cheaper.
export function ListTotalsCard({ prices }: { prices: (ItemPrice | undefined)[] }) {
  const t = useT();
  const locale = t.meta.intlLocale;
  const totals = listTotals(
    prices.map((p) => ({
      offers: p?.state === "matched" ? p.offers : {},
      deal: p && p.state !== "pending" ? p.deal : null,
    }))
  );
  if (totals.withDeals.items === 0) return null;

  const cheaper =
    totals.perChain.lidl.items === totals.perChain.kaufland.items
      ? totals.perChain.lidl.total <= totals.perChain.kaufland.total
        ? "lidl"
        : "kaufland"
      : null;
  const rows: { key: string; label: string; total: number; items: number; strong?: boolean }[] = [
    ...FULL_CHAINS.filter((c) => totals.perChain[c].items > 0).map((c) => ({
      key: c,
      label: CHAIN_NAMES[c],
      ...totals.perChain[c],
      strong: c === cheaper,
    })),
  ];
  if (totals.combined.items > 0) rows.push({ key: "mix", label: t.shopping.prices.bestMix, ...totals.combined });
  // Only worth a line when Billa's offers make the bill cheaper or price more of it.
  const dealsHelp =
    totals.withDeals.total < totals.combined.total - 0.005 || totals.withDeals.items > totals.combined.items;
  if (dealsHelp) rows.push({ key: "deals", label: t.shopping.prices.withDeals, ...totals.withDeals });

  return (
    <section className="mt-4 rounded-2xl border border-line bg-surface px-4 py-3 shadow-[0_1px_3px_rgba(60,45,25,0.06)]">
      <p className="font-serif text-lg font-semibold text-ink">{t.shopping.prices.totalsTitle}</p>
      <p className="text-xs text-subtle">{t.shopping.prices.totalsHint}</p>
      <dl className="mt-2 divide-y divide-line">
        {rows.map((row) => (
          <div key={row.key} className="flex items-baseline justify-between gap-3 py-1.5">
            <dt
              className={`text-sm ${
                row.key === "mix" ? "font-semibold text-forest" : row.key === "deals" ? "font-semibold text-terracotta-dark" : "text-ink-soft"
              }`}
            >
              {row.label}
            </dt>
            <dd className="flex items-baseline gap-2">
              <span className="text-xs tabular-nums text-subtle">
                {t.shopping.prices.coverage(row.items, totals.itemCount)}
              </span>
              <span
                className={`min-w-[4.5rem] text-right font-serif text-lg font-semibold tabular-nums ${
                  row.key === "mix" || row.strong ? "text-forest" : row.key === "deals" ? "text-terracotta-dark" : "text-ink"
                }`}
              >
                {formatEuro(row.total, locale)}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      {totals.unpriced > 0 && <p className="mt-1 text-xs text-subtle">{t.shopping.prices.unpriced(totals.unpriced)}</p>}
    </section>
  );
}
