import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { completeJson, isLlmConfigured } from "@/lib/llm";
import { itemKey } from "@/lib/storeSections";
import { scheduleMatching } from "@/lib/prices/matchQueue";
import { lowerFirst, splitIngredient, type CleanIngredient, type IngredientLine } from "./normalize";

const MAX_KNOWN_NAMES = 400;
const MAX_NAMES_PER_CALL = 60;

// The household's main ingredient names, most used first: what its recipes use, plus names that
// other names point to. Written as in the recipes.
export async function householdIngredientNames(householdId: string, limit = MAX_KNOWN_NAMES): Promise<string[]> {
  const [ingredients, aliases] = await Promise.all([
    prisma.ingredient.findMany({ where: { recipe: { householdId } }, select: { name: true } }),
    prisma.ingredientAlias.findMany({ where: { householdId }, select: { alias: true, name: true } }),
  ]);
  // Names that are merged into another one aren't main names, even if a recipe still uses them.
  const replaced = new Set(aliases.filter((a) => a.alias !== itemKey(a.name)).map((a) => a.alias));
  const counts = new Map<string, { name: string; count: number }>();
  for (const name of [...ingredients.map((i) => i.name), ...aliases.map((a) => a.name)]) {
    const key = itemKey(name);
    if (!key || replaced.has(key)) continue;
    const entry = counts.get(key) ?? { name: name.trim(), count: 0 };
    entry.count += 1;
    counts.set(key, entry);
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((e) => e.name);
}

async function aliasMap(householdId: string, keys: string[]): Promise<Map<string, string>> {
  if (keys.length === 0) return new Map();
  const rows = await prisma.ingredientAlias.findMany({ where: { householdId, alias: { in: keys } } });
  return new Map(rows.map((r) => [r.alias, r.name]));
}

// Cleans ingredient lines and swaps in the household's main names, without AI. Used on save.
export async function applyAliases(householdId: string, lines: IngredientLine[]): Promise<CleanIngredient[]> {
  const clean = lines.map(splitIngredient);
  const aliases = await aliasMap(householdId, [...new Set(clean.map((i) => itemKey(i.name)))]);
  return clean.map((i) => ({ ...i, name: lowerFirst(aliases.get(itemKey(i.name)) ?? i.name) }));
}

// One name (a shopping list item or pantry entry), cleaned and swapped for its main name.
export async function resolveIngredientName(householdId: string, name: string): Promise<string> {
  const [clean] = await applyAliases(householdId, [{ name, quantity: 0, unit: "" }]);
  return clean.name;
}

// ---- Matching new names to known ones (AI) ----

const CANONICAL_PROMPT = `You keep the ingredient names of a household's recipes consistent, so the shopping list adds up.
You get the names already in use and some new names. For each new name, give the name to use instead.
- If it is the same thing to buy as a name in use, return that name exactly as written there. Same thing means:
  a synonym or regional word ("кромид лук" = "лук"), singular or plural, a counted form ("2 моркова" -> "моркови"),
  a spelling or typing variant, the same in another language ("onion" -> "лук"), or extra words that don't change
  what you buy ("пресен магданоз" -> "магданоз", "глава лук" -> "лук").
- Otherwise return the plain shop name: same language, lowercase, no brand, amount or preparation; plural for things
  bought and counted in pieces ("домати", "яйца", "моркови"), singular for the rest ("брашно", "сол", "олио", "кайма").
- Different products stay apart: "черен пипер" is not "червен пипер", "доматено пюре" is not "домати",
  "пилешко филе" is not "пилешки бутчета", "кисело мляко" is not "прясно мляко".
- Words that change what you buy stay in the name ("пушена сланина", "кисело зеле"). Preparation ("нарязан",
  "настърган", "пресован", "ситно") goes to "note"; otherwise "note" is "".
Reply with a single JSON object mapping each new name, exactly as given, to {"name": "...", "note": "..."}.
Example: {"глава кромид лук": {"name": "лук", "note": ""}, "настърган кашкавал": {"name": "кашкавал", "note": "настърган"}}`;

type Canonical = { name: string; note: string };

async function askCanonical(known: string[], fresh: string[]): Promise<Map<string, Canonical>> {
  const result = new Map<string, Canonical>();
  for (let i = 0; i < fresh.length; i += MAX_NAMES_PER_CALL) {
    const batch = fresh.slice(i, i + MAX_NAMES_PER_CALL);
    const reply = (await completeJson(
      [
        { role: "system", content: CANONICAL_PROMPT },
        {
          role: "user",
          content: `Names in use:\n${JSON.stringify(known)}\n\nNew names:\n${JSON.stringify(batch)}`,
        },
      ],
      { maxTokens: 3000, waitForRateLimitMs: 30_000 }
    )) as Record<string, unknown>;
    for (const [raw, value] of Object.entries(reply ?? {})) {
      if (!value || typeof value !== "object") continue;
      const v = value as Record<string, unknown>;
      const name = typeof v.name === "string" ? lowerFirst(v.name.trim()) : "";
      const note = typeof v.note === "string" ? v.note.trim() : "";
      if (name) result.set(itemKey(raw), { name, note });
    }
  }
  return result;
}

// Checks names not seen before against the household's other names: each one either joins an
// existing name (the recipes are updated) or is kept, in its plain shop form. Either way it is
// remembered, so it's only asked about once.
export async function canonicalizeNames(householdId: string, names: string[]) {
  const keys = [...new Set(names.map(itemKey).filter(Boolean))];
  if (keys.length === 0 || !isLlmConfigured()) return;
  const seen = await aliasMap(householdId, keys);
  const fresh = keys.filter((k) => !seen.has(k));
  if (fresh.length === 0) return;

  const freshSet = new Set(fresh);
  const known = (await householdIngredientNames(householdId)).filter((n) => !freshSet.has(itemKey(n)));
  const answers = await askCanonical(known, fresh);

  for (const key of fresh) {
    const answer = answers.get(key);
    if (!answer) continue; // asked again next time
    if (itemKey(answer.name) === key && !answer.note) {
      await prisma.ingredientAlias.upsert({
        where: { householdId_alias: { householdId, alias: key } },
        create: { householdId, alias: key, name: answer.name },
        update: {},
      });
    } else {
      await mergeIngredientNames(householdId, [key], answer.name, answer.note);
    }
  }
}

// ---- Background queue, one job per household (like product matching) ----

const running = new Set<string>();
const queued = new Map<string, Set<string>>();

// Runs canonicalizeNames after the response has been sent.
export function scheduleCanonicalize(householdId: string, names: string[]) {
  const queue = queued.get(householdId) ?? new Set<string>();
  names.forEach((name) => queue.add(name));
  queued.set(householdId, queue);
  if (running.has(householdId)) return;

  running.add(householdId);
  after(async () => {
    try {
      for (;;) {
        const batch = [...(queued.get(householdId) ?? [])];
        queued.delete(householdId);
        if (batch.length === 0) break;
        await canonicalizeNames(householdId, batch);
      }
    } catch (err) {
      console.error("Ingredient name check failed", err);
    } finally {
      running.delete(householdId);
    }
  });
}

// ---- Merging ----

// Renames every use of the `from` names (any spelling) to `to`: recipe ingredients, store product
// matches, store sections, the pantry and shopping lists, and remembers the old names so they map
// to `to` from now on. `note` is added to the recipe lines that change (e.g. "настърган").
export async function mergeIngredientNames(householdId: string, from: string[], to: string, note = "") {
  const target = to.trim();
  const toKey = itemKey(target);
  if (!toKey) return;
  const fromKeys = new Set(from.map(itemKey).filter(Boolean));
  const moved = [...fromKeys].filter((k) => k !== toKey);

  const [ingredients, listItems, matches, sections, pantry, aliases] = await Promise.all([
    prisma.ingredient.findMany({ where: { recipe: { householdId } } }),
    prisma.shoppingListItem.findMany({ where: { householdId } }),
    prisma.ingredientMatch.findMany({ where: { householdId, name: { in: [...moved, toKey] } } }),
    prisma.ingredientSection.findMany({ where: { householdId, name: { in: [...moved, toKey] } } }),
    prisma.pantryItem.findMany({ where: { householdId, name: { in: [...moved, toKey] } } }),
    prisma.ingredientAlias.findMany({ where: { householdId } }),
  ]);

  const affected = ingredients.filter((i) => fromKeys.has(itemKey(i.name)) || fromKeys.has(itemKey(splitIngredient(i).name)));
  const matchByName = new Map(matches.map((m) => [m.name, m]));
  const sectionByName = new Map(sections.map((s) => [s.name, s]));
  const keptMatch = matchByName.get(toKey)?.manual
    ? null
    : moved.map((k) => matchByName.get(k)).find((m) => m?.manual);
  const keptSection = sectionByName.has(toKey) ? null : moved.map((k) => sectionByName.get(k)).find(Boolean);
  const inPantry = moved.some((k) => pantry.some((p) => p.name === k)) && !pantry.some((p) => p.name === toKey);

  await prisma.$transaction([
    ...affected.map((i) => {
      const clean = splitIngredient(i);
      const notes = [clean.note, note].filter(Boolean).join(", ");
      return prisma.ingredient.update({
        where: { id: i.id },
        data: { name: target, unit: clean.unit, note: notes || null },
      });
    }),
    ...listItems
      .filter((item) => fromKeys.has(itemKey(item.name)) && item.name !== target)
      .map((item) => prisma.shoppingListItem.update({ where: { id: item.id }, data: { name: target } })),

    // A hand-picked product choice survives the merge; the AI's matches are simply redone.
    ...(keptMatch
      ? [
          prisma.ingredientMatch.deleteMany({ where: { householdId, name: toKey } }),
          prisma.ingredientMatch.create({
            data: { ...keptMatch, householdId, name: toKey, matchedAt: new Date() },
          }),
        ]
      : []),
    prisma.ingredientMatch.deleteMany({ where: { householdId, name: { in: moved } } }),
    ...(keptSection
      ? [prisma.ingredientSection.create({ data: { householdId, name: toKey, section: keptSection.section } })]
      : []),
    prisma.ingredientSection.deleteMany({ where: { householdId, name: { in: moved } } }),
    ...(inPantry ? [prisma.pantryItem.create({ data: { householdId, name: toKey } })] : []),
    prisma.pantryItem.deleteMany({ where: { householdId, name: { in: moved } } }),

    // Old names, and names that pointed to them, now lead to the target.
    ...aliases
      .filter((a) => fromKeys.has(itemKey(a.name)) && a.name !== target)
      .map((a) =>
        prisma.ingredientAlias.update({
          where: { householdId_alias: { householdId, alias: a.alias } },
          data: { name: target },
        })
      ),
    ...[...moved, toKey].map((alias) =>
      prisma.ingredientAlias.upsert({
        where: { householdId_alias: { householdId, alias } },
        create: { householdId, alias, name: target },
        update: { name: target },
      })
    ),
  ]);

  scheduleMatching(householdId, [target], { now: true });
}

// Stops mapping an old name to its main name; recipes keep what they have now.
export async function removeIngredientAlias(householdId: string, alias: string) {
  await prisma.ingredientAlias.deleteMany({ where: { householdId, alias: itemKey(alias) } });
}

// ---- Finding duplicates among names already in use (suggestions only) ----

const DUPLICATES_PROMPT = `You tidy up the ingredient names of a household's recipes so the shopping list adds up.
Group the names that are the same thing to buy: synonyms ("кромид лук" and "лук"), singular and plural, counted
forms ("моркова"), spelling variants, the same in another language, extra words that don't change what you buy
("пресен магданоз", "глава лук"). Different products stay apart ("черен пипер" vs "червен пипер", "доматено пюре"
vs "домати", "кисело мляко" vs "прясно мляко").
For each group give the name to use: one of the group's names when one is already plain, otherwise the plain shop
name (same language, lowercase, no brand or preparation; plural for things counted in pieces, singular otherwise).
Also list single names that aren't in their plain shop form, as a group of one with the better name.
Reply with a single JSON object: {"groups": [{"name": "лук", "members": ["лук", "глава лук", "кромид лук"]}]}.
Copy members exactly as given. Leave out names that are fine on their own.`;

export type DuplicateSuggestion = { name: string; members: string[] };

export async function findDuplicateNames(householdId: string): Promise<DuplicateSuggestion[]> {
  const ingredients = await prisma.ingredient.findMany({
    where: { recipe: { householdId } },
    select: { name: true, quantity: true, unit: true, note: true },
  });
  // Every spelling written in recipes, by key: "Лук" and "лук" are both listed, so merging unifies them.
  const written = new Map<string, Set<string>>();
  for (const i of ingredients) {
    const spellings = written.get(itemKey(i.name)) ?? new Set<string>();
    spellings.add(i.name.trim());
    written.set(itemKey(i.name), spellings);
  }
  if (written.size === 0) return [];

  // The rules first: "глава лук, нарязан" is about "лук" before the AI sees it.
  const cleanByKey = new Map<string, string>();
  for (const i of ingredients) cleanByKey.set(itemKey(i.name), splitIngredient(i).name);
  const cleanNames = [...new Set([...cleanByKey.values()].map((n) => n.toLocaleLowerCase()))];

  const groups = new Map<string, Set<string>>(); // target name -> written names
  const add = (target: string, member: string) => {
    const set = groups.get(target) ?? new Set<string>();
    set.add(member);
    groups.set(target, set);
  };

  let aiGroups: { name: string; members: string[] }[] = [];
  if (isLlmConfigured()) {
    const reply = (await completeJson(
      [
        { role: "system", content: DUPLICATES_PROMPT },
        { role: "user", content: JSON.stringify(cleanNames) },
      ],
      { maxTokens: 4000, waitForRateLimitMs: 20_000 }
    )) as { groups?: unknown };
    if (Array.isArray(reply?.groups)) {
      aiGroups = reply.groups.flatMap((g) => {
        const name = typeof g?.name === "string" ? lowerFirst(g.name.trim()) : "";
        const members = Array.isArray(g?.members) ? g.members.filter((m: unknown) => typeof m === "string") : [];
        return name && members.length > 0 ? [{ name, members }] : [];
      });
    }
  }
  const targetOfClean = new Map<string, string>();
  for (const g of aiGroups) for (const m of g.members) targetOfClean.set(itemKey(m), g.name);

  for (const [key, spellings] of written) {
    const clean = cleanByKey.get(key)!;
    const target = targetOfClean.get(itemKey(clean)) ?? clean;
    for (const spelling of spellings) add(target, spelling);
  }

  return [...groups.entries()]
    .map(([name, members]) => ({ name, members: [...members].sort((a, b) => a.localeCompare(b)) }))
    // Only groups that would change something.
    .filter((g) => g.members.length > 1 || g.members[0] !== g.name)
    .sort((a, b) => b.members.length - a.members.length || a.name.localeCompare(b.name));
}
