// Price helpers shared by the server and the shopping list in the browser.

export type Chain = "lidl" | "kaufland" | "billa";
export const CHAIN_NAMES: Record<Chain, string> = { lidl: "Lidl", kaufland: "Kaufland", billa: "Billa" };
// Chains with their whole range in the price data. Billa only has its brochure offers, so it never
// gets a full bill or a recipe cost of its own.
export type FullChain = "lidl" | "kaufland";
export const FULL_CHAINS: FullChain[] = ["lidl", "kaufland"];

export type PricedProduct = {
  id: string;
  chain: Chain;
  name: string;
  price: number;
  promoPrice: number | null;
  packAmount: number | null;
  packUnit: string | null; // "g" | "ml" | "pcs" | "kg" (price per kg)
  packApprox: boolean;
  // Brochure offers only: the last day of the offer and its conditions.
  validTo?: Date | null;
  cardOnly?: boolean;
  offerNote?: string | null;
};

export type BaseUnit = "g" | "ml" | "pcs";

// What you pay today: the promo price when there is one.
export function currentPrice(p: PricedProduct): number {
  return p.promoPrice ?? p.price;
}

// Price of one gram, millilitre or piece, or null when the pack size isn't known.
export function unitPrice(p: PricedProduct): { price: number; unit: BaseUnit } | null {
  const price = currentPrice(p);
  if (p.packUnit === "kg") return { price: price / 1000, unit: "g" };
  if ((p.packUnit === "g" || p.packUnit === "ml" || p.packUnit === "pcs") && p.packAmount && p.packAmount > 0) {
    return { price: price / p.packAmount, unit: p.packUnit };
  }
  return null;
}

// The cheapest product of each chain. Products with a known size are compared per gram /
// millilitre / piece and preferred over ones without; those are compared by pack price.
export function cheapestByChain(products: PricedProduct[]): Partial<Record<Chain, PricedProduct>> {
  const best: Partial<Record<Chain, PricedProduct>> = {};
  for (const p of products) {
    const current = best[p.chain];
    if (!current || isCheaper(p, current)) best[p.chain] = p;
  }
  return best;
}

function isCheaper(a: PricedProduct, b: PricedProduct): boolean {
  const ua = unitPrice(a);
  const ub = unitPrice(b);
  if (ua && ub && ua.unit === ub.unit) return ua.price < ub.price;
  if (ua && !ub) return true;
  if (!ua && ub) return false;
  return currentPrice(a) < currentPrice(b);
}

const PER_UNIT_LABEL: Record<BaseUnit, { factor: number; bg: string; en: string }> = {
  g: { factor: 1000, bg: "кг", en: "kg" },
  ml: { factor: 1000, bg: "л", en: "l" },
  pcs: { factor: 1, bg: "бр", en: "pc" },
};

export function formatEuro(amount: number, intlLocale: string): string {
  return new Intl.NumberFormat(intlLocale, { style: "currency", currency: "EUR" }).format(amount);
}

// "1,70 €/кг", "0,25 €/бр"; null when the size is unknown or it's just the pack price again.
export function formatUnitPrice(p: PricedProduct, intlLocale: string): string | null {
  const u = unitPrice(p);
  if (!u || p.packUnit === "kg") return null;
  const label = PER_UNIT_LABEL[u.unit];
  return `${formatEuro(u.price * label.factor, intlLocale)}/${intlLocale.startsWith("bg") ? label.bg : label.en}`;
}

// "1 кг", "500 г", "~700 г", "10 бр", or "за кг" when sold by weight.
export function formatPack(p: PricedProduct, intlLocale: string): string | null {
  const bg = intlLocale.startsWith("bg");
  if (p.packUnit === "kg") return bg ? "за кг" : "per kg";
  if (!p.packAmount || !p.packUnit) return null;
  const n = (v: number) => new Intl.NumberFormat(intlLocale, { maximumFractionDigits: 2 }).format(v);
  const approx = p.packApprox ? "~" : "";
  if (p.packUnit === "g") return p.packAmount >= 1000 ? `${approx}${n(p.packAmount / 1000)} ${bg ? "кг" : "kg"}` : `${approx}${n(p.packAmount)} ${bg ? "г" : "g"}`;
  if (p.packUnit === "ml") return p.packAmount >= 1000 ? `${approx}${n(p.packAmount / 1000)} ${bg ? "л" : "l"}` : `${approx}${n(p.packAmount)} ${bg ? "мл" : "ml"}`;
  return `${n(p.packAmount)} ${bg ? "бр" : "pcs"}`;
}

// What the shopping list shows about an item's price.
// `deal` is the best Billa brochure offer that fits, if there is one this week.
export type ItemPrice =
  | { state: "pending" } // not matched yet; the AI is on it
  | { state: "none"; manual: boolean; deal?: Offer | null } // not in the price data, or marked as not sold
  | {
      state: "matched";
      manual: boolean;
      category: number;
      offers: Partial<Record<FullChain, Offer>>;
      deal?: Offer | null;
    };

// ---- What a needed quantity costs ----

// A recipe or list quantity in grams, millilitres or pieces.
export type Need = { amount: number; unit: BaseUnit };

const NEED_UNITS: Record<string, Need> = {};
const alias = (names: string[], need: Need) => names.forEach((n) => (NEED_UNITS[n] = need));
alias(["г", "гр", "гр.", "грама", "g", "gr", "gram", "grams"], { amount: 1, unit: "g" });
alias(["кг", "кг.", "kg"], { amount: 1000, unit: "g" });
alias(["мл", "мл.", "ml"], { amount: 1, unit: "ml" });
alias(["л", "л.", "l", "литър", "литра", "liter", "litre"], { amount: 1000, unit: "ml" });
alias(["с.л.", "с.л", "сл", "с. л.", "супена лъжица", "супени лъжици", "tbsp", "tablespoon"], { amount: 15, unit: "ml" });
alias(["ч.л.", "ч.л", "чл", "ч. л.", "чаена лъжичка", "чаени лъжички", "tsp", "teaspoon"], { amount: 5, unit: "ml" });
alias(["ч.ч.", "ч.ч", "чч", "ч. ч.", "чаена чаша", "чаени чаши", "чаша", "чаши"], { amount: 200, unit: "ml" });
alias(["cup", "cups"], { amount: 240, unit: "ml" });
alias(["щипка", "щипки", "pinch"], { amount: 0.5, unit: "g" });
alias(["бр", "бр.", "брой", "броя", "pcs", "pc", "piece", "pieces", "скилидка", "скилидки", "връзка", "връзки", "глава", "глави", "стрък", "стръка"], {
  amount: 1,
  unit: "pcs",
});

// "500 гр" -> 500 g, "2 с.л." -> 30 ml, "3 бр" or "3" -> 3 pieces; null for "на вкус" (0) or unknown units.
export function toNeed(quantity: number, unit: string): Need | null {
  if (!(quantity > 0)) return null;
  const u = unit.trim().toLocaleLowerCase();
  const base = u === "" ? { amount: 1, unit: "pcs" as const } : NEED_UNITS[u];
  return base ? { amount: quantity * base.amount, unit: base.unit } : null;
}

// The need in the product's own unit: grams and millilitres are treated as equal (close enough
// for cooking), pieces go through the ingredient's typical weight per piece.
function needIn(unit: BaseUnit, need: Need, gramsPerPiece: number | null): number | null {
  if (need.unit === unit) return need.amount;
  if (need.unit !== "pcs" && unit !== "pcs") return need.amount;
  if (!gramsPerPiece) return null;
  return need.unit === "pcs" ? need.amount * gramsPerPiece : need.amount / gramsPerPiece;
}

export type Offer = {
  product: PricedProduct;
  // What you pay for the need: whole packs, or the exact weight for goods sold by the kilo.
  // null when the need can't be priced (no quantity, or no way to convert it).
  cost: number | null;
  packs: number | null; // packs to buy; null when sold by weight or not priced
  // What the amount actually used costs (for meal costs, step 4).
  usedCost: number | null;
};

export function priceOffer(product: PricedProduct, need: Need | null, gramsPerPiece: number | null): Offer {
  const none: Offer = { product, cost: null, packs: null, usedCost: null };
  const unit = unitPrice(product);
  if (!need) return none;
  if (!unit) {
    // Size unknown: assume one pack covers it.
    return { product, cost: currentPrice(product), packs: 1, usedCost: null };
  }
  const amount = needIn(unit.unit, need, gramsPerPiece);
  if (amount === null) return none;
  const usedCost = amount * unit.price;
  if (product.packUnit === "kg") return { product, cost: usedCost, packs: null, usedCost };
  // Whole packs; a few percent over a pack still counts as that pack (500 g "1 кг" bag, etc.).
  const packs = Math.max(1, Math.ceil(amount / product.packAmount! - 0.05));
  return { product, cost: packs * currentPrice(product), packs, usedCost };
}

// Per chain, the fitting product that costs least for the need (or, without a usable need,
// the cheapest per kg/l/piece).
export function bestOffers(
  products: PricedProduct[],
  need: Need | null,
  gramsPerPiece: number | null
): Partial<Record<Chain, Offer>> {
  const best: Partial<Record<Chain, Offer>> = {};
  for (const product of products) {
    const offer = priceOffer(product, need, gramsPerPiece);
    const current = best[product.chain];
    const better =
      !current ||
      (offer.cost !== null && current.cost !== null
        ? offer.cost < current.cost - 0.001 || (Math.abs(offer.cost - current.cost) <= 0.001 && isCheaper(offer.product, current.product))
        : offer.cost !== null
          ? true
          : current.cost === null && isCheaper(offer.product, current.product));
    if (better) best[product.chain] = offer;
  }
  return best;
}

export type ListTotals = {
  perChain: Record<FullChain, { total: number; items: number }>;
  combined: { total: number; items: number };
  // Like combined, but also taking Billa's offers where they're cheaper.
  withDeals: { total: number; items: number };
  unpriced: number; // items with no price at any chain
  itemCount: number;
};

// Totals of what's left to buy, per chain and buying each item where it's cheapest.
export function listTotals(items: { offers: Partial<Record<FullChain, Offer>>; deal?: Offer | null }[]): ListTotals {
  const totals: ListTotals = {
    perChain: { lidl: { total: 0, items: 0 }, kaufland: { total: 0, items: 0 } },
    combined: { total: 0, items: 0 },
    withDeals: { total: 0, items: 0 },
    unpriced: 0,
    itemCount: items.length,
  };
  for (const { offers, deal } of items) {
    let cheapest: number | null = null;
    for (const chain of FULL_CHAINS) {
      const cost = offers[chain]?.cost;
      if (cost == null) continue;
      totals.perChain[chain].total += cost;
      totals.perChain[chain].items++;
      cheapest = cheapest === null ? cost : Math.min(cheapest, cost);
    }
    if (cheapest !== null) {
      totals.combined.total += cheapest;
      totals.combined.items++;
    }
    const best = deal?.cost != null && (cheapest === null || deal.cost < cheapest) ? deal.cost : cheapest;
    if (best === null) totals.unpriced++;
    else {
      totals.withDeals.total += best;
      totals.withDeals.items++;
    }
  }
  return totals;
}

// What a recipe costs to cook, counting only the amounts used (2 tbsp of flour, not the bag),
// each ingredient at the cheaper of the two shops.
export type RecipeCost = {
  total: number; // for the recipe's servings, EUR
  perServing: number;
  priced: number; // ingredients with a price
  counted: number; // ingredients with an amount (those "to taste" are left out)
};
