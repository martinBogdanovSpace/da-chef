import type { PrismaClient } from "../../generated/prisma/client";
import { parsePackSize, searchName } from "./productName";

// Billa doesn't report prices to "Колко струва", but publishes its weekly brochure as plain text
// for blind and visually impaired shoppers. Both the current and the upcoming brochure are read.
const BASE_URL = "https://ssbbilla.site";
export const BILLA_PAGES = ["catalog/sedmichna-broshura", "catalog/predstoyashta-broshura"];

export type BillaOffer = {
  name: string;
  price: number; // promo price, EUR
  oldPrice: number | null; // the price before, when the brochure gives it
  validFrom: string; // "2026-10-08"
  validTo: string; // last day, "2026-10-14"
  cardOnly: boolean;
  note: string | null;
};

export async function fetchBillaPage(path: string): Promise<string> {
  const res = await fetch(`${BASE_URL}/${path}`, { headers: { "User-Agent": "Mozilla/5.0 (compatible; da-chef)" } });
  if (!res.ok) throw new Error(`Billa ${path}: HTTP ${res.status}`);
  return res.text();
}

const ENTITIES: Record<string, string> = { quot: '"', amp: "&", apos: "'", "#39": "'", nbsp: " ", lt: "<", gt: ">" };

function text(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(quot|amp|apos|#39|nbsp|lt|gt);/g, (_, e: string) => ENTITIES[e])
    .replace(/\s+/g, " ")
    .trim();
}

const pad = (n: number | string) => String(n).padStart(2, "0");

// "от четвъртък 08.10, до сряда 14.10.2026 г." (also inside section headings); the start's year is
// the end's, or the year before when the offer runs over New Year.
const VALIDITY =
  /от\s+(?:понеделник|вторник|сряда|четвъртък|петък|събота|неделя)\s+(\d{1,2})\.(\d{1,2})\.?(?:\d{4})?[\s,]*(?:г\.)?\s*до\s+(?:понеделник|вторник|сряда|четвъртък|петък|събота|неделя)\s+(\d{1,2})\.(\d{1,2})\.(\d{4})/i;

function parseValidity(value: string): { validFrom: string; validTo: string } | null {
  const m = VALIDITY.exec(value);
  if (!m) return null;
  const [, fromDay, fromMonth, toDay, toMonth, toYear] = m;
  const fromYear = Number(fromMonth) > Number(toMonth) ? Number(toYear) - 1 : Number(toYear);
  return {
    validFrom: `${fromYear}-${pad(fromMonth)}-${pad(fromDay)}`,
    validTo: `${toYear}-${pad(toMonth)}-${pad(toDay)}`,
  };
}

// Offer labels in front of the product: "Супер цена - ", "Кинг оферти - Сега в Billa - ".
const LABEL =
  /^(супер цена|кинг оферт[аи]|сега в billa|само с billa (?:card|app)|с billa (?:card|app)|billa card|кешбек оферта|ниска цена|нова (?:ниска )?цена|ново|топ оферта|мега оферта|уикенд оферта|специална оферта|\S+ оферт[аи])$/i;

// Brochure remarks that aren't part of the product's name.
const REMARKS = [
  /\s*Продукт,?\s*маркиран със синя звезда/gi,
  /\s*Оферта,?\s*маркирана със синя звезда/gi,
  /\s*Кешбек в Billa Card\s*-\s*[\d.,]+\s*(?:€|лв\.?)?/gi,
  /\s*Произход\s*-\s*\S+/gi,
];
const LIMIT = /\s*(До \d+\s*(?:бр|кг|опаковки)\.?\s*на клиент[^*]*?)\*?\s*$/i;

function parseName(raw: string): { name: string; cardOnly: boolean; note: string | null } {
  let value = raw;
  let note: string | null = null;
  const limit = LIMIT.exec(value);
  if (limit) {
    note = limit[1].trim();
    value = value.slice(0, limit.index);
  }
  for (const remark of REMARKS) value = value.replace(remark, " ");

  const parts = value.split(" - ").map((p) => p.trim());
  const labels: string[] = [];
  while (parts.length > 1 && LABEL.test(parts[0])) labels.push(parts.shift()!);
  const cardOnly = labels.some((l) => /billa card/i.test(l) && !/кешбек/i.test(l));
  // App-only prices are noted rather than flagged: the app and the card are different things.
  const app = labels.find((l) => /billa app/i.test(l));
  if (app) note = [app, note].filter(Boolean).join(". ");
  return { name: parts.join(" - ").replace(/\s+/g, " ").replace(/\*+$/, "").trim(), cardOnly, note };
}

// Euro amounts in a piece of the page ("2.29 €"); the lev amounts and percentages are skipped.
function euros(html: string): number[] {
  const values: number[] = [];
  for (const m of html.matchAll(/<span class="price">([^<]*)<\/span>\s*<span class="currency">([^<]*)<\/span>/g)) {
    const value = Number(m[1].trim().replace(",", "."));
    if (m[2].trim() === "€" && Number.isFinite(value) && value > 0) values.push(value);
  }
  return values;
}

// Every priced offer on a brochure page. Each product row has the name, then the old price with
// the discount, then the new price; rows without a price are headings, notes or footnotes.
// A page whose brochure isn't out yet (or is between brochures) only says "Очаквайте скоро!"; that
// gives no offers rather than an error.
export function parseBillaPage(html: string): BillaOffer[] {
  const content = text(html);
  const page = parseValidity(content);
  if (!page) {
    if (/очаквайте скоро/i.test(content)) return [];
    const title = /<title>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() ?? "no title";
    throw new Error(`Billa brochure: no validity dates found (${title}; ${html.length} bytes): ${content.slice(0, 300)}`);
  }
  let section = page;

  const offers: BillaOffer[] = [];
  for (const block of html.split('<div class="product">').slice(1)) {
    const cells = block.split(/<div (?=class="(?:actualProduct|priceText|discount)"|style="float)/).slice(1);
    if (cells.length < 2) continue;
    const label = text(cells[0].replace(/^[^>]*>/, ""));
    const newPrice = euros(cells.at(-1)!).at(-1);
    if (newPrice === undefined) {
      // A heading may start a part of the brochure with other dates; a full week resets them.
      const dates = parseValidity(label);
      if (dates) section = dates;
      continue;
    }
    const before = euros(cells.slice(1, -1).join(""));
    const { name, cardOnly, note } = parseName(label);
    if (!name) continue;
    offers.push({
      name,
      price: newPrice,
      oldPrice: before.length > 0 && before[0] > newPrice ? before[0] : null,
      ...section,
      cardOnly,
      note,
    });
  }
  return offers;
}

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

// Today's date in Bulgaria, as a UTC midnight like the offers' dates.
export function billaToday(now = new Date()): Date {
  return day(now.toLocaleDateString("en-CA", { timeZone: "Europe/Sofia" }));
}

// Saves the offers, one row per offer and brochure week (the same product next week is a new row).
// Offers that ended over two weeks ago are removed.
export async function saveBillaOffers(
  prisma: PrismaClient,
  offers: BillaOffer[],
  now = new Date()
): Promise<{ created: number; updated: number; removed: number }> {
  const rows = new Map<string, BillaOffer>();
  for (const offer of offers) rows.set(`${offer.validFrom}:${searchName(offer.name)}`.slice(0, 300), offer);

  const existing = new Map(
    (await prisma.product.findMany({ where: { chain: "billa", code: { in: [...rows.keys()] } } })).map((p) => [p.code, p])
  );
  const toCreate = [];
  const toUpdate = [];
  for (const [code, offer] of rows) {
    const pack = parsePackSize(offer.name);
    const fields = {
      name: offer.name,
      searchName: searchName(offer.name),
      // Billa offers aren't sorted into the official product types; they're matched by name.
      category: 0,
      price: offer.oldPrice ?? offer.price,
      promoPrice: offer.price,
      priceDate: day(offer.validFrom),
      validFrom: day(offer.validFrom),
      validTo: day(offer.validTo),
      cardOnly: offer.cardOnly,
      offerNote: offer.note,
    };
    const current = existing.get(code);
    if (!current) {
      toCreate.push({
        chain: "billa",
        code,
        ...fields,
        packAmount: pack?.amount ?? null,
        packUnit: pack?.unit ?? null,
        packApprox: pack?.approx ?? false,
        packSource: pack ? "name" : null,
        firstSeen: now,
        lastSeen: now,
      });
    } else if (
      current.price !== fields.price ||
      current.promoPrice !== fields.promoPrice ||
      current.validTo?.getTime() !== fields.validTo.getTime() ||
      current.cardOnly !== fields.cardOnly
    ) {
      toUpdate.push({ id: current.id, data: { ...fields, lastSeen: now } });
    }
  }

  if (toCreate.length > 0) await prisma.product.createMany({ data: toCreate, skipDuplicates: true });
  if (toUpdate.length > 0) {
    await prisma.$transaction(toUpdate.map((u) => prisma.product.update({ where: { id: u.id }, data: u.data })));
  }
  const cutoff = new Date(billaToday(now).getTime() - 14 * 24 * 60 * 60 * 1000);
  const { count: removed } = await prisma.product.deleteMany({ where: { chain: "billa", validTo: { lt: cutoff } } });
  return { created: toCreate.length, updated: toUpdate.length, removed };
}
