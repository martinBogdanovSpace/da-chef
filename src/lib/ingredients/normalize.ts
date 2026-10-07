// Rule-based clean-up of ingredient lines, without AI: "ч.л. чесън, пресован" becomes
// unit "ч.л.", name "чесън", note "пресован". Safe to run on the client and the server.

export type IngredientLine = { name: string; quantity: number; unit: string; note?: string | null };
export type CleanIngredient = { name: string; quantity: number; unit: string; note: string | null };

// Each unit's usual spelling, then the other ways people write it.
const UNIT_SPELLINGS: [string, string[]][] = [
  ["гр", ["г", "г.", "гр.", "грам", "грама"]],
  ["кг", ["кг.", "килограм", "килограма"]],
  ["мл", ["мл."]],
  ["л", ["л.", "литър", "литра"]],
  ["бр", ["бр.", "брой", "броя"]],
  ["с.л.", ["с.л", "сл", "сл.", "с. л.", "с. л", "супена лъжица", "супени лъжици"]],
  ["ч.л.", ["ч.л", "чл", "чл.", "ч. л.", "ч. л", "чаена лъжичка", "чаени лъжички", "лъжичка", "лъжички"]],
  ["ч.ч.", ["ч.ч", "чч", "ч. ч.", "чаена чаша", "чаени чаши", "чаша", "чаши"]],
  ["щипка", ["щипки"]],
  ["скилидка", ["скилидки"]],
  ["връзка", ["връзки"]],
  ["глава", ["глави"]],
  ["стрък", ["стръка", "стръкчета"]],
  ["пакет", ["пакета", "пакетче", "пакетчета"]],
  ["g", ["gr", "gram", "grams"]],
  ["kg", []],
  ["ml", []],
  ["l", []],
  ["pcs", ["pc", "piece", "pieces"]],
  ["tbsp", ["tablespoon", "tablespoons"]],
  ["tsp", ["teaspoon", "teaspoons"]],
  ["cup", ["cups"]],
  ["pinch", ["pinches"]],
  ["clove", ["cloves"]],
  ["bunch", ["bunches"]],
];

const UNITS = new Map<string, string>();
for (const [unit, spellings] of UNIT_SPELLINGS) {
  UNITS.set(unit, unit);
  for (const spelling of spellings) UNITS.set(spelling, unit);
}

// Longest first, so "супена лъжица" wins over a shorter spelling at the start of a name.
const LEADING_UNITS = [...UNITS.keys()].sort((a, b) => b.length - a.length);

// The usual spelling of a unit ("чл" -> "ч.л.", "грама" -> "гр"); unknown units are kept as written.
export function normalizeUnit(unit: string): string {
  const clean = unit.trim().replace(/\s+/g, " ");
  return UNITS.get(clean.toLocaleLowerCase()) ?? clean;
}

// Endings that describe how much or when, not what to buy: "сол на вкус", "магданоз за поръсване".
const NOTE_ENDINGS =
  /\s+((?:на|по) вкус|по желание|за (?:поръсване|сервиране|украса|мазане|пържене|намазване|гарниране)|to taste|for (?:serving|garnish|frying|greasing)|optional)$/iu;

const tidy = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:.\-–—]+|[\s,;:\-–—]+$/g, "")
    .trim();

// "Лук" -> "лук", "Пилешко филе" -> "пилешко филе": ingredient names are written in lowercase, so
// "Лук" and "лук" read the same everywhere. A first word with capitals inside ("КФМ", "McCain")
// is left alone.
export function lowerFirst(name: string): string {
  const first = name.split(" ")[0];
  return /^\p{Lu}\p{Ll}*$/u.test(first) ? name.charAt(0).toLocaleLowerCase() + name.slice(1) : name;
}

function joinNotes(...notes: (string | null | undefined)[]): string | null {
  const parts = notes.map((n) => tidy(n ?? "")).filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : null;
}

export function splitIngredient(line: IngredientLine): CleanIngredient {
  let name = tidy(line.name);
  let unit = normalizeUnit(line.unit);
  const notes: string[] = [];

  // A unit written into the name: "ч.л. чесън", "глава лук" (only when the unit field is empty).
  if (!unit) {
    const lower = name.toLocaleLowerCase();
    const found = LEADING_UNITS.find((u) => lower.startsWith(`${u} `));
    if (found) {
      unit = UNITS.get(found)!;
      name = tidy(name.slice(found.length));
    }
  }

  // "ориз (бял, дългозърнест)" -> note "бял, дългозърнест"
  name = name.replace(/\(([^)]*)\)/g, (_, inside: string) => {
    notes.push(inside);
    return " ";
  });
  name = tidy(name);

  // "лук, нарязан на ситно" -> note "нарязан на ситно"
  const comma = name.indexOf(",");
  if (comma > 0) {
    notes.push(name.slice(comma + 1));
    name = tidy(name.slice(0, comma));
  }

  // "пилешки бульон или вода" -> name "пилешки бульон", note "или вода"
  const or = / (или|or) /iu.exec(name);
  if (or && or.index > 0) {
    notes.push(name.slice(or.index + 1));
    name = tidy(name.slice(0, or.index));
  }

  const ending = NOTE_ENDINGS.exec(name);
  if (ending && ending.index > 0) {
    notes.unshift(ending[1]);
    name = tidy(name.slice(0, ending.index));
  }

  // Never leave the name empty: keep what was typed if the rules ate all of it.
  if (!name) return { name: tidy(line.name), quantity: line.quantity, unit: normalizeUnit(line.unit), note: joinNotes(line.note) };

  return { name: lowerFirst(name), quantity: line.quantity, unit, note: joinNotes(...notes, line.note) };
}

// How an ingredient line reads: "лук (нарязан)".
export function ingredientLabel(name: string, note: string | null | undefined): string {
  return note ? `${name} (${note})` : name;
}
