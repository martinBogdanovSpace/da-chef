import { unzipSync } from "fflate";
import type { PrismaClient } from "../../generated/prisma/client";
import { categoryPack, isKeptCategory } from "./categories";
import { parsePackSize, searchName } from "./productName";

// Daily open data of the "Колко струва" price portal (КЗП): one ZIP per day with a CSV per chain.
const BASE_URL = "https://www.kolkostruva.bg";

// CSV file names start with the chain's name, e.g. "Лидл България_131071587.csv".
// Billa only reports its in-store pharmacies, so it isn't imported.
export const CHAINS = {
  lidl: "Лидл България",
  kaufland: "Кауфланд България",
} as const;
export type Chain = keyof typeof CHAINS;

// "2026-10-04" for every day the portal has a file, newest first.
export async function listAvailableDates(): Promise<string[]> {
  const res = await fetch(`${BASE_URL}/opendata`);
  if (!res.ok) throw new Error(`Open data page: HTTP ${res.status}`);
  const html = await res.text();
  const dates = [...html.matchAll(/opendata_files\/(\d{4}-\d{2}-\d{2})\.zip/g)].map((m) => m[1]);
  return [...new Set(dates)].sort().reverse();
}

// The day's CSV text per chain; chains missing from that day's archive are left out.
export async function downloadDay(date: string): Promise<Partial<Record<Chain, string>>> {
  const res = await fetch(`${BASE_URL}/opendata_files/${date}.zip`);
  if (!res.ok) throw new Error(`Archive ${date}: HTTP ${res.status}`);
  const zip = new Uint8Array(await res.arrayBuffer());

  // Names are UTF-8; also accept them as raw Latin-1 in case an archive lacks the UTF-8 flag.
  const chainOf = (name: string) =>
    (Object.keys(CHAINS) as Chain[]).find(
      (chain) =>
        name.startsWith(CHAINS[chain]) || Buffer.from(name, "latin1").toString("utf8").startsWith(CHAINS[chain])
    );

  const files = unzipSync(zip, { filter: (file) => chainOf(file.name) !== undefined });
  const result: Partial<Record<Chain, string>> = {};
  for (const [name, data] of Object.entries(files)) {
    const chain = chainOf(name);
    if (chain) result[chain] = new TextDecoder("utf-8").decode(data).replace(/^﻿/, "");
  }
  return result;
}

// One CSV line, leniently: chains differ (Lidl quotes every field, Kaufland only fields with
// commas) and some names contain stray unescaped quotes ("Сирене "Х" 400г"). A quote opens a
// field only at its start and closes it only before a comma or the end of the line; any other
// quote is kept as text.
export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let i = 0;
  while (i <= line.length) {
    let field = "";
    if (line[i] === '"') {
      i++;
      while (i < line.length) {
        if (line[i] === '"') {
          if (line[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          if (i + 1 === line.length || line[i + 1] === ",") {
            i++;
            break;
          }
        }
        field += line[i++];
      }
    } else {
      while (i < line.length && line[i] !== ",") field += line[i++];
    }
    fields.push(field);
    i++; // skip the comma
  }
  return fields;
}

// Records are one per line in the portal's files (no field spans lines).
export function* parseCsv(text: string): Generator<string[]> {
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line) yield parseCsvLine(line);
  }
}

// Store names that belong to the chain. A chain's file has at times held another chain's
// stores (the "Kaufland" file of 2026-10-01 listed "Гранд Маркет Жанет"), so rows from other
// stores are dropped. Lidl names its stores "129 - Асеновград/ул. ...".
const STORE_PATTERNS: Record<Chain, RegExp> = {
  lidl: /^\d+\s*-\s*\S/,
  kaufland: /кауфланд|kaufland/i,
};

// Prices use a decimal point or comma ("3.45", "7,72"); "" and "0.00" mean no price.
function price(value: string | undefined): number | null {
  const n = parseFloat((value ?? "").trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function mostCommon<T>(values: T[]): T | undefined {
  const counts = new Map<T, number>();
  let best: T | undefined;
  let bestCount = 0;
  for (const value of values) {
    const count = (counts.get(value) ?? 0) + 1;
    counts.set(value, count);
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

export type ChainProduct = {
  code: string;
  name: string;
  category: number;
  price: number;
  promoPrice: number | null;
};

// One entry per product code. The file has a row per store; chains price nationally, so the
// most common price is taken (and a promo price only when most stores have it).
export function summarizeChainFile(
  chain: Chain,
  text: string
): { rows: number; foreignRows: number; products: ChainProduct[] } {
  const rows = parseCsv(text);
  const header = rows.next().value ?? [];
  const col = (title: string) => header.indexOf(title);
  const [STORE, NAME, CODE, CATEGORY, PRICE, PROMO] = [
    col("Търговски обект"),
    col("Наименование на продукта"),
    col("Код на продукта"),
    col("Категория"),
    col("Цена на дребно"),
    col("Цена в промоция"),
  ];
  if ([STORE, NAME, CODE, CATEGORY, PRICE, PROMO].includes(-1)) {
    throw new Error(`Unexpected CSV columns: ${header.join(", ")}`);
  }

  const byCode = new Map<string, { names: string[]; categories: number[]; prices: number[]; promos: number[] }>();
  let count = 0;
  let foreignRows = 0;
  for (const row of rows) {
    if (row.length !== header.length) continue;
    if (!STORE_PATTERNS[chain].test(row[STORE].trim())) {
      foreignRows++;
      continue;
    }
    count++;
    const code = row[CODE]?.trim();
    const regular = price(row[PRICE]);
    if (!code || regular === null) continue;
    const entry = byCode.get(code) ?? { names: [], categories: [], prices: [], promos: [] };
    entry.names.push(row[NAME].trim());
    entry.categories.push(Number(row[CATEGORY]));
    entry.prices.push(regular);
    const promo = price(row[PROMO]);
    if (promo !== null && promo < regular) entry.promos.push(promo);
    byCode.set(code, entry);
  }

  const products: ChainProduct[] = [];
  for (const [code, entry] of byCode) {
    const category = mostCommon(entry.categories)!;
    if (!Number.isInteger(category) || !isKeptCategory(category)) continue;
    products.push({
      code,
      name: mostCommon(entry.names)!,
      category,
      price: mostCommon(entry.prices)!,
      promoPrice: entry.promos.length * 2 >= entry.prices.length ? mostCommon(entry.promos)! : null,
    });
  }
  return { rows: count, foreignRows, products };
}

const sameNumber = (a: number | null, b: number | null) =>
  a === b || (a !== null && b !== null && Math.abs(a - b) < 0.005);

// Adds new products and updates changed ones. Never deletes: a chain missing from a day, or a
// partial file, just leaves the last known prices (lastSeen shows when each was last reported).
// Prices from an older day never overwrite those from a newer one.
export async function saveChainProducts(
  prisma: PrismaClient,
  chain: Chain,
  date: Date,
  products: ChainProduct[]
): Promise<{ created: number; updated: number }> {
  const existing = new Map(
    (await prisma.product.findMany({ where: { chain } })).map((p) => [p.code, p])
  );
  const toCreate = [];
  const toUpdate = [];
  const seen: string[] = [];

  for (const p of products) {
    const parsed = parsePackSize(p.name);
    const byCategory = categoryPack(p.category, parsed !== null);
    const packFields = byCategory
      ? { packAmount: byCategory.amount, packUnit: byCategory.unit, packApprox: false, packSource: "category" }
      : parsed
        ? { packAmount: parsed.amount, packUnit: parsed.unit, packApprox: parsed.approx, packSource: "name" }
        : { packAmount: null, packUnit: null, packApprox: false, packSource: null };
    const pack = byCategory ?? parsed;
    const fields = {
      name: p.name,
      searchName: searchName(p.name),
      category: p.category,
      price: p.price,
      promoPrice: p.promoPrice,
      priceDate: date,
    };
    const current = existing.get(p.code);
    if (!current) {
      toCreate.push({ chain, code: p.code, ...fields, ...packFields, firstSeen: date, lastSeen: date });
      continue;
    }
    if (current.priceDate > date) continue;
    const changed =
      current.name !== p.name ||
      current.category !== p.category ||
      !sameNumber(current.price, p.price) ||
      !sameNumber(current.promoPrice, p.promoPrice);
    // A size read from the name always wins; an AI estimate is kept until the name changes.
    const keepEstimate = !pack && current.packSource === "ai" && current.name === p.name;
    if (changed) {
      toUpdate.push({ id: current.id, data: { ...fields, ...(keepEstimate ? {} : packFields), lastSeen: date } });
    } else {
      seen.push(current.id);
    }
  }

  if (toCreate.length > 0) await prisma.product.createMany({ data: toCreate, skipDuplicates: true });
  for (let i = 0; i < toUpdate.length; i += 100) {
    await prisma.$transaction(
      toUpdate.slice(i, i + 100).map((u) => prisma.product.update({ where: { id: u.id }, data: u.data }))
    );
  }
  if (seen.length > 0) {
    await prisma.product.updateMany({
      where: { id: { in: seen }, lastSeen: { lt: date } },
      data: { lastSeen: date, priceDate: date },
    });
  }
  return { created: toCreate.length, updated: toUpdate.length };
}

export type ImportReport = {
  date: string;
  chain: Chain;
  status: "imported" | "skipped" | "missing";
  rows?: number;
  foreignRows?: number; // rows from other chains' stores, dropped
  products?: number;
  created?: number;
  updated?: number;
};

// Imports one day for every chain, skipping chains already imported for that day.
export async function importDay(prisma: PrismaClient, date: string, force = false): Promise<ImportReport[]> {
  const day = new Date(`${date}T00:00:00.000Z`);
  const chains = Object.keys(CHAINS) as Chain[];
  const done = new Set(
    (await prisma.priceImport.findMany({ where: { date: day } })).map((i) => i.chain)
  );
  const pending = force ? chains : chains.filter((c) => !done.has(c));
  if (pending.length === 0) return chains.map((chain) => ({ date, chain, status: "skipped" as const }));

  const files = await downloadDay(date);
  const reports: ImportReport[] = [];
  for (const chain of chains) {
    if (!pending.includes(chain)) {
      reports.push({ date, chain, status: "skipped" });
      continue;
    }
    const text = files[chain];
    if (!text) {
      reports.push({ date, chain, status: "missing" });
      continue;
    }
    const { rows, foreignRows, products } = summarizeChainFile(chain, text);
    if (products.length === 0) {
      reports.push({ date, chain, status: "missing", foreignRows });
      continue;
    }
    const { created, updated } = await saveChainProducts(prisma, chain, day, products);
    await prisma.priceImport.upsert({
      where: { chain_date: { chain, date: day } },
      create: { chain, date: day, rows, products: products.length },
      update: { rows, products: products.length, importedAt: new Date() },
    });
    reports.push({ date, chain, status: "imported", rows, foreignRows, products: products.length, created, updated });
  }
  return reports;
}
