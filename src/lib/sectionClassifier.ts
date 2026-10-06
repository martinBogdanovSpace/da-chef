import { prisma } from "@/lib/prisma";
import { completeJson, isLlmConfigured } from "@/lib/llm";
import { STORE_SECTIONS, isStoreSection, itemKey, type StoreSection } from "@/lib/storeSections";

const MAX_NAMES_PER_CALL = 80;

const PROMPT = `You sort grocery items into supermarket sections.
Sections: ${STORE_SECTIONS.join(", ")}.
produce = fruit, vegetables, fresh herbs; bakery = bread, dough, pastry sheets; meat = meat, fish, sausages;
dairy = milk, cheese, yogurt, butter, cream, eggs; pantry = flour, sugar, rice, pasta, beans, oil, vinegar, nuts;
spices = salt, pepper, spices, dried herbs, sauces, ketchup, mustard, stock cubes; canned = tins and jars;
frozen = frozen food; drinks = water, juice, wine, beer; other = anything else (e.g. foil, baking paper).
Item names may be in Bulgarian or English. Reply with a single JSON object mapping each item, exactly as given, to one section key,
for example: {"сирене": "dairy", "домати": "produce"}`;

async function askLlm(names: string[]): Promise<Map<string, StoreSection>> {
  const result = new Map<string, StoreSection>();
  if (!isLlmConfigured()) return result;
  for (let i = 0; i < names.length; i += MAX_NAMES_PER_CALL) {
    const batch = names.slice(i, i + MAX_NAMES_PER_CALL);
    try {
      const reply = (await completeJson(
        [
          { role: "system", content: PROMPT },
          { role: "user", content: JSON.stringify(batch) },
        ],
        { maxTokens: 1500, waitForRateLimitMs: 20_000 }
      )) as Record<string, unknown>;
      for (const [name, section] of Object.entries(reply)) {
        if (isStoreSection(section)) result.set(itemKey(name), section);
      }
    } catch (err) {
      // Unclassified items fall back to "other" and are retried next time.
      console.error("Section classification failed", err);
    }
  }
  return result;
}

// The store section for each name (by itemKey). Known names come from the household's memory;
// new ones are classified by the LLM once and remembered.
export async function classifyIngredients(householdId: string, names: string[]): Promise<Map<string, StoreSection>> {
  const keys = [...new Set(names.map(itemKey).filter(Boolean))];
  const sections = new Map<string, StoreSection>();
  if (keys.length === 0) return sections;

  const known = await prisma.ingredientSection.findMany({ where: { householdId, name: { in: keys } } });
  for (const row of known) if (isStoreSection(row.section)) sections.set(row.name, row.section);

  const unknown = keys.filter((key) => !sections.has(key));
  if (unknown.length > 0) {
    const learned = await askLlm(unknown);
    const rows = unknown.flatMap((key) => {
      const section = learned.get(key);
      return section ? [{ householdId, name: key, section }] : [];
    });
    if (rows.length > 0) await prisma.ingredientSection.createMany({ data: rows, skipDuplicates: true });
    for (const row of rows) sections.set(row.name, row.section);
  }

  return sections;
}

// Remembers a section the user picked by hand, so it sticks for future lists.
export async function rememberSection(householdId: string, name: string, section: StoreSection) {
  const key = itemKey(name);
  await prisma.ingredientSection.upsert({
    where: { householdId_name: { householdId, name: key } },
    create: { householdId, name: key, section },
    update: { section },
  });
}
