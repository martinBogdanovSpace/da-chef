// Price helpers shared by the server and the shopping list in the browser.

export type Chain = "lidl" | "kaufland";
export const CHAIN_NAMES: Record<Chain, string> = { lidl: "Lidl", kaufland: "Kaufland" };

export type PricedProduct = {
  id: string;
  chain: Chain;
  name: string;
  price: number;
  promoPrice: number | null;
  packAmount: number | null;
  packUnit: string | null; // "g" | "ml" | "pcs" | "kg" (price per kg)
  packApprox: boolean;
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
export type ItemPrice =
  | { state: "pending" } // not matched yet; the AI is on it
  | { state: "none"; manual: boolean } // not in the price data, or marked as not sold
  | { state: "matched"; manual: boolean; category: number; offers: Partial<Record<Chain, PricedProduct>> };
