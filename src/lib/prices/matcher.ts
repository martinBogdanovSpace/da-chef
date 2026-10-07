import { prisma } from "@/lib/prisma";
import { completeJson, isLlmConfigured } from "@/lib/llm";
import { itemKey } from "@/lib/storeSections";
import { WHOLESALE_CATEGORIES, categoryLabel } from "./categories";
import { searchName } from "./productName";
import { FULL_CHAINS, type Chain, type PricedProduct } from "./pricing";
import { billaToday } from "./billa";

// Products not reported for this long are treated as gone from the shelves.
const FRESH_DAYS = 21;
// Prompts stay small: Groq's free tier allows 8000 tokens a minute (Gemini's far more).
const MAX_CANDIDATES = 25;
const MAX_CANDIDATES_PER_CALL = 50;
const MAX_NAMES_PER_CATEGORY_CALL = 40;
const DEFAULT_BUDGET_MS = 90_000;
const PARALLEL_CALLS = 3;

function freshSince() {
  return new Date(Date.now() - FRESH_DAYS * 24 * 60 * 60 * 1000);
}

// Products of the full-range chains still on the shelves.
function onShelf() {
  return { chain: { in: FULL_CHAINS }, lastSeen: { gte: freshSince() } };
}

const productSelect = {
  id: true,
  chain: true,
  name: true,
  price: true,
  promoPrice: true,
  packAmount: true,
  packUnit: true,
  packApprox: true,
  validTo: true,
  cardOnly: true,
  offerNote: true,
} as const;

const CATEGORY_PROMPT = `You map recipe ingredients (Bulgarian or English) to supermarket product types.
For each ingredient list the product type codes a shopper could buy it as: usually one, more when the list splits
the same product (eggs size M and L; packed and loose cheese). Give [] when no type fits (spices, fresh herbs,
cream, yeast, baking powder and many others are not in the list).
Pick the plain product: "лук" is onion (not a salami), "сирене" is white brined cheese, "мляко" is fresh milk,
"кайма" is minced meat, "брашно" is type 500 flour unless "екстра" is said, "боб" is dry beans.
Reply with a single JSON object mapping each ingredient, exactly as given, to an array of codes,
for example: {"лук": [55], "яйца": [31, 32], "черен пипер": []}`;

const PRODUCT_PROMPT = `You pick which supermarket products fit recipe ingredients.
Each ingredient comes with candidate products as "key | chain | name | price EUR | size" (size "?" = not stated).
Choose every candidate a home cook could use for the ingredient: the same kind of product, any brand or pack size.
Leave out different variants (turkey for chicken, marinated, flavoured or smoked versions, ready meals, bulk catering
packs over 3 kg) unless the ingredient asks for them. If none fit, choose none.
Also give gramsPerPiece: the typical weight in grams of one piece of the ingredient when recipes count it in pieces
(onion 150, potato 200, carrot 80, garlic clove 5, egg 60, lemon 120), otherwise null.
For chosen products whose size is "?", estimate the usual pack: {"amount": number, "unit": "g" | "ml" | "pcs"},
or {"unit": "kg"} when the price is per kg. Fresh meat, poultry, fish, produce and cheese or sausages without a
stated size are almost always sold by weight, so use {"unit": "kg"} for them; packaged goods (milk, yogurt,
flour, pasta, eggs, butter, tins) have a pack size.
Reply with a single JSON object only:
{"ingredients": {"<ingredient>": {"products": ["k1", "k4"], "gramsPerPiece": null}}, "sizes": {"k4": {"amount": 400, "unit": "g"}}}`;

type Candidate = PricedProduct & { category: number; searchName: string };

// How many of the ingredient's word stems a product's name shares.
function stemScorer(ingredient: string): (p: { searchName: string }) => number {
  const stems = searchName(ingredient)
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length >= 3)
    .map((w) => w.slice(0, 4));
  return (p) => stems.filter((s) => p.searchName.includes(s)).length;
}

// Candidates most likely to fit first: sharing a word stem with the ingredient, then cheaper.
function rankCandidates(ingredient: string, products: Candidate[]): Candidate[] {
  const score = stemScorer(ingredient);
  return [...products]
    .sort((a, b) => score(b) - score(a) || a.price - b.price)
    .slice(0, MAX_CANDIDATES);
}

function sizeLabel(p: Candidate): string {
  if (p.packUnit === "kg") return "per kg";
  if (p.packAmount && p.packUnit) return `${p.packApprox ? "~" : ""}${p.packAmount} ${p.packUnit}`;
  return "?";
}

async function classifyCategories(
  names: string[],
  categories: number[],
  deadline: number
): Promise<Map<string, number[]>> {
  const result = new Map<string, number[]>();
  const known = new Set(categories);
  const list = categories.map((c) => `${c}: ${categoryLabel(c)}`).join("\n");
  for (let i = 0; i < names.length; i += MAX_NAMES_PER_CATEGORY_CALL) {
    const batch = names.slice(i, i + MAX_NAMES_PER_CATEGORY_CALL);
    const reply = (await completeJson(
      [
        { role: "system", content: `${CATEGORY_PROMPT}\n\nProduct types:\n${list}` },
        { role: "user", content: JSON.stringify(batch) },
      ],
      { maxTokens: 1500, waitForRateLimitMs: Math.max(0, deadline - Date.now()) }
    )) as Record<string, unknown>;
    for (const [name, codes] of Object.entries(reply)) {
      const list = (Array.isArray(codes) ? codes : [codes]).map(Number).filter((n) => known.has(n));
      result.set(itemKey(name), [...new Set(list)]);
    }
  }
  return result;
}

type Choice = { productIds: string[]; gramsPerPiece: number | null };
type Size = { amount: number; unit: "g" | "ml" | "pcs" } | { amount: 1; unit: "kg" };

function parseSize(value: unknown): Size | null {
  const v = (value ?? {}) as { amount?: unknown; unit?: unknown };
  if (v.unit === "kg") return { amount: 1, unit: "kg" };
  const amount = Number(v.amount);
  if ((v.unit === "g" || v.unit === "ml" || v.unit === "pcs") && Number.isFinite(amount) && amount > 0 && amount <= 50000) {
    return { amount, unit: v.unit };
  }
  return null;
}

// One call for a few ingredients, each with its candidate list.
async function chooseProducts(
  items: { name: string; candidates: Candidate[] }[],
  deadline: number
): Promise<{ choices: Map<string, Choice>; sizes: Map<string, Size> }> {
  const byKey = new Map<string, Candidate>();
  let next = 1;
  const blocks = items.map(({ name, candidates }) => {
    const lines = candidates.map((p) => {
      const key = `k${next++}`;
      byKey.set(key, p);
      return `${key} | ${p.chain} | ${p.name} | ${p.price.toFixed(2)} | ${sizeLabel(p)}`;
    });
    return `Ingredient: ${name}\n${lines.join("\n")}`;
  });

  const reply = (await completeJson(
    [
      { role: "system", content: PRODUCT_PROMPT },
      { role: "user", content: blocks.join("\n\n") },
    ],
    { maxTokens: 2500, waitForRateLimitMs: Math.max(0, deadline - Date.now()) }
  )) as { ingredients?: Record<string, { products?: unknown; gramsPerPiece?: unknown }>; sizes?: Record<string, unknown> };

  const choices = new Map<string, Choice>();
  const allowed = new Map(items.map(({ name, candidates }) => [itemKey(name), new Set(candidates.map((c) => c.id))]));
  for (const [name, choice] of Object.entries(reply.ingredients ?? {})) {
    const key = itemKey(name);
    const ok = allowed.get(key);
    if (!ok) continue;
    const ids = (Array.isArray(choice?.products) ? choice.products : [])
      .map((k) => byKey.get(String(k))?.id)
      .filter((id): id is string => !!id && ok.has(id));
    const grams = Number(choice?.gramsPerPiece);
    choices.set(key, {
      productIds: [...new Set(ids)],
      gramsPerPiece: Number.isFinite(grams) && grams > 0 && grams < 5000 ? grams : null,
    });
  }

  const sizes = new Map<string, Size>();
  for (const [key, value] of Object.entries(reply.sizes ?? {})) {
    const product = byKey.get(key);
    const size = parseSize(value);
    if (product && size && !product.packUnit) sizes.set(product.id, size);
  }
  return { choices, sizes };
}

// Finds store products for the household's ingredient names that have no match yet
// (or for `names` again when `force` is set; hand-picked matches are never replaced).
// Waits out the AI's rate limit for up to `budgetMs`; names not done by then are retried next time.
export async function matchIngredients(
  householdId: string,
  names: string[],
  { force = false, budgetMs = DEFAULT_BUDGET_MS }: { force?: boolean; budgetMs?: number } = {}
): Promise<number> {
  const deadline = Date.now() + budgetMs;
  if (!isLlmConfigured()) return 0;
  const keys = [...new Set(names.map(itemKey).filter(Boolean))];
  if (keys.length === 0) return 0;

  const existing = await prisma.ingredientMatch.findMany({ where: { householdId, name: { in: keys } } });
  const skip = new Set(existing.filter((m) => m.manual || !force).map((m) => m.name));
  const todo = keys.filter((k) => !skip.has(k));
  if (todo.length === 0) return 0;

  const products: Candidate[] = (
    await prisma.product.findMany({
      where: onShelf(),
      select: { ...productSelect, category: true, searchName: true },
    })
  ).map((p) => ({ ...p, chain: p.chain as Chain }));
  const byCategory = new Map<number, Candidate[]>();
  for (const p of products) {
    if (WHOLESALE_CATEGORIES.has(p.category)) continue; // buckets and wheels, not for home cooking
    byCategory.set(p.category, [...(byCategory.get(p.category) ?? []), p]);
  }

  let categories: Map<string, number[]>;
  try {
    categories = await classifyCategories(todo, [...byCategory.keys()].sort((a, b) => a - b), deadline);
  } catch (err) {
    console.error("Ingredient category matching failed", err);
    return 0;
  }

  type Result = { category: number | null } & Choice;
  let saved = 0;
  // Saved as soon as each answer arrives, so a cut-off run keeps what it found.
  async function save(results: [string, Result][], sizes: Map<string, Size> = new Map()) {
    const now = new Date();
    await prisma.$transaction([
      ...results.map(([name, r]) =>
        prisma.ingredientMatch.upsert({
          where: { householdId_name: { householdId, name } },
          create: { householdId, name, ...r, matchedAt: now },
          update: { ...r, manual: false, matchedAt: now },
        })
      ),
      ...[...sizes].map(([id, size]) =>
        prisma.product.updateMany({
          // Only fill in sizes still missing (the import may have read one meanwhile).
          where: { id, packUnit: null },
          data: {
            packAmount: size.amount,
            packUnit: size.unit,
            packApprox: size.unit !== "kg" && size.unit !== "pcs",
            packSource: "ai",
          },
        })
      ),
    ]);
    saved += results.length;
  }

  const notSold: [string, Result][] = [];
  const pending: { name: string; category: number; candidates: Candidate[] }[] = [];
  for (const name of todo) {
    const codes = categories.get(name);
    if (!codes) continue; // not answered: retry next time
    if (codes.length === 0) {
      notSold.push([name, { category: null, productIds: [], gramsPerPiece: null }]);
    } else {
      const candidates = rankCandidates(name, codes.flatMap((c) => byCategory.get(c) ?? []));
      pending.push({ name, category: codes[0], candidates });
    }
  }
  if (notSold.length > 0) await save(notSold);

  // A few ingredients per call, keeping each prompt small.
  const batches: (typeof pending)[] = [];
  for (const item of pending) {
    const last = batches.at(-1);
    const size = last?.reduce((n, i) => n + i.candidates.length, 0) ?? Infinity;
    if (last && size + item.candidates.length <= MAX_CANDIDATES_PER_CALL) last.push(item);
    else batches.push([item]);
  }

  // A few calls at a time: each one takes a while, and Gemini's quota allows it.
  let next = 0;
  let stopped = false;
  async function worker() {
    while (!stopped && next < batches.length) {
      const batch = batches[next++];
      try {
        const reply = await chooseProducts(batch, deadline);
        const results = batch.flatMap((item): [string, Result][] => {
          const choice = reply.choices.get(item.name);
          return choice ? [[item.name, { category: item.category, ...choice }]] : [];
        });
        await save(results, reply.sizes);
      } catch (err) {
        // Out of time waiting for the rate limits, or no usable reply; the rest is retried next time.
        console.error("Ingredient product matching failed", err);
        stopped = true;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL_CALLS, batches.length) }, worker));
  return saved;
}

export type IngredientOffer = {
  category: number | null;
  manual: boolean;
  gramsPerPiece: number | null;
  products: (PricedProduct & { priceDate: Date })[];
  deals: PricedProduct[]; // Billa brochure offers valid today
  dealsStale: boolean; // a newer brochure hasn't been checked for this name yet
};

// Brochure offers valid on `today` (or later, with `upcoming`).
function dealWhere(upcoming = false) {
  const today = billaToday();
  return { chain: "billa", validTo: { gte: today }, ...(upcoming ? {} : { validFrom: { lte: today } }) };
}

// When the newest brochure offers came in; names checked before then are checked again.
async function latestDealImport(): Promise<Date | null> {
  const row = await prisma.product.aggregate({ where: { chain: "billa" }, _max: { firstSeen: true } });
  return row._max.firstSeen;
}

// The match and its fitting products (still on the shelves) for each ingredient name, by itemKey.
export async function loadMatches(householdId: string, names: string[]): Promise<Map<string, IngredientOffer>> {
  const keys = [...new Set(names.map(itemKey).filter(Boolean))];
  const matches = await prisma.ingredientMatch.findMany({ where: { householdId, name: { in: keys } } });
  const ids = [...new Set(matches.flatMap((m) => m.productIds))];
  const dealIds = [...new Set(matches.flatMap((m) => m.offerIds))];
  const select = { ...productSelect, priceDate: true };
  const [products, deals, latest] = await Promise.all([
    prisma.product.findMany({ where: { id: { in: ids }, ...onShelf() }, select }),
    dealIds.length > 0
      ? prisma.product.findMany({ where: { id: { in: dealIds }, ...dealWhere() }, select })
      : Promise.resolve([]),
    latestDealImport(),
  ]);
  const byId = new Map([...products, ...deals].map((p) => [p.id, { ...p, chain: p.chain as Chain }]));
  return new Map(
    matches.map((m) => [
      m.name,
      {
        category: m.category,
        manual: m.manual,
        gramsPerPiece: m.gramsPerPiece,
        products: m.productIds.map((id) => byId.get(id)).filter((p) => p !== undefined),
        deals: m.offerIds.map((id) => byId.get(id)).filter((p) => p !== undefined),
        dealsStale: latest !== null && (!m.offersCheckedAt || m.offersCheckedAt < latest),
      },
    ])
  );
}

const MAX_DEAL_CANDIDATES = 12;

// Finds which Billa brochure offers (this week's and next week's) fit the household's ingredient
// names. Brochures cover far more than the official product types, so offers are found by name:
// those sharing a word stem with the ingredient go to the AI, which keeps the ones that fit.
// Each name is checked once per brochure import.
export async function matchDeals(householdId: string, names: string[], { budgetMs = DEFAULT_BUDGET_MS } = {}) {
  const deadline = Date.now() + budgetMs;
  const latest = await latestDealImport();
  if (!latest || !isLlmConfigured()) return;
  const keys = [...new Set(names.map(itemKey).filter(Boolean))];
  const todo = (await prisma.ingredientMatch.findMany({ where: { householdId, name: { in: keys } } })).filter(
    (m) => !m.offersCheckedAt || m.offersCheckedAt < latest
  );
  if (todo.length === 0) return;

  const offers: Candidate[] = (
    await prisma.product.findMany({
      where: dealWhere(true),
      select: { ...productSelect, category: true, searchName: true },
    })
  ).map((p) => ({ ...p, chain: p.chain as Chain }));

  const checked: string[] = [];
  const pending: { name: string; candidates: Candidate[] }[] = [];
  for (const match of todo) {
    const score = stemScorer(match.name);
    const candidates = offers
      .map((p) => ({ p, s: score(p) }))
      .filter((c) => c.s > 0)
      .sort((a, b) => b.s - a.s || a.p.price - b.p.price)
      .slice(0, MAX_DEAL_CANDIDATES)
      .map((c) => c.p);
    if (candidates.length === 0) checked.push(match.name);
    else pending.push({ name: match.name, candidates });
  }

  const now = new Date();
  if (checked.length > 0) {
    await prisma.ingredientMatch.updateMany({
      where: { householdId, name: { in: checked } },
      data: { offerIds: [], offersCheckedAt: now },
    });
  }

  // Same batching as product matching: a few ingredients per call.
  const batches: (typeof pending)[] = [];
  for (const item of pending) {
    const last = batches.at(-1);
    const size = last?.reduce((n, i) => n + i.candidates.length, 0) ?? Infinity;
    if (last && size + item.candidates.length <= MAX_CANDIDATES_PER_CALL) last.push(item);
    else batches.push([item]);
  }
  for (const batch of batches) {
    try {
      const reply = await chooseProducts(batch, deadline);
      await prisma.$transaction([
        ...batch.map((item) =>
          prisma.ingredientMatch.update({
            where: { householdId_name: { householdId, name: item.name } },
            data: { offerIds: reply.choices.get(item.name)?.productIds ?? [], offersCheckedAt: now },
          })
        ),
        ...[...reply.sizes].map(([id, size]) =>
          prisma.product.updateMany({
            where: { id, packUnit: null },
            data: {
              packAmount: size.amount,
              packUnit: size.unit,
              packApprox: size.unit !== "kg" && size.unit !== "pcs",
              packSource: "ai",
            },
          })
        ),
      ]);
    } catch (err) {
      // Out of time or no usable reply; the rest is checked next time.
      console.error("Billa offer matching failed", err);
      return;
    }
  }
}

// Product types that can be matched to, for choosing by hand.
export async function matchCategories(): Promise<{ code: number; label: string }[]> {
  const rows = await prisma.product.groupBy({
    by: ["category"],
    where: { ...onShelf(), category: { notIn: [...WHOLESALE_CATEGORIES] } },
    orderBy: { category: "asc" },
  });
  return rows.map((r) => ({ code: r.category, label: categoryLabel(r.category) }));
}

// Products of a category (both chains, still on the shelves), for choosing by hand.
export async function categoryProducts(category: number): Promise<PricedProduct[]> {
  const products = await prisma.product.findMany({
    where: { category, ...onShelf() },
    select: productSelect,
    orderBy: [{ chain: "asc" }, { price: "asc" }],
  });
  return products.map((p) => ({ ...p, chain: p.chain as Chain }));
}
