import type { RecipeFormValues } from "@/app/(app)/recipes/actions";
import { splitIngredient } from "@/lib/ingredients/normalize";

const OPEN = "<recipe>";
const CLOSE = "</recipe>";

// The part of an assistant reply meant for the reader (hides the machine-readable block,
// including a partially streamed opening tag).
export function visibleText(content: string): string {
  const start = content.indexOf(OPEN);
  let text = start === -1 ? content : content.slice(0, start);
  for (let n = OPEN.length - 1; n > 0; n--) {
    if (text.endsWith(OPEN.slice(0, n))) {
      text = text.slice(0, -n);
      break;
    }
  }
  // The model sometimes bolds names despite being asked for plain text.
  return text.replace(/\*\*(.+?)\*\*/g, "$1").trimEnd();
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = parseFloat(value.replace(",", "."));
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function minutes(value: unknown): number | null {
  const n = num(value);
  return n !== null && n >= 0 ? Math.round(n) : null;
}

function toIngredient(value: unknown): RecipeFormValues["ingredients"] {
  if (typeof value === "string") {
    return value.trim() ? [splitIngredient({ name: value, quantity: 0, unit: "" })] : [];
  }
  if (!value || typeof value !== "object") return [];
  const v = value as Record<string, unknown>;
  const name = str(v.name);
  if (!name) return [];
  // The model sometimes still writes "лук, нарязан" into the name; split it the same way a save would.
  return [splitIngredient({ name, quantity: Math.max(0, num(v.quantity) ?? 0), unit: str(v.unit), note: str(v.note) })];
}

function toStep(value: unknown): RecipeFormValues["steps"] {
  const raw = typeof value === "string" ? value : str((value as Record<string, unknown> | null)?.instruction);
  const instruction = raw.trim().replace(/^\d+[.)]\s*/, "");
  return instruction ? [{ instruction }] : [];
}

// The ids of the user's categories named in the block (matched ignoring case; unknown names are dropped).
function toCategoryIds(value: unknown, categories: { id: string; name: string }[]): string[] {
  if (!Array.isArray(value)) return [];
  const names = value.map((v) => str(v).toLocaleLowerCase()).filter(Boolean);
  return categories.filter((c) => names.includes(c.name.toLocaleLowerCase())).map((c) => c.id);
}

// Parses the <recipe> block from a finished assistant reply, or returns null if there isn't a usable one.
export function extractRecipe(
  content: string,
  categories: { id: string; name: string }[] = []
): RecipeFormValues | null {
  const start = content.indexOf(OPEN);
  const end = start === -1 ? -1 : content.indexOf(CLOSE, start);
  if (end === -1) return null;

  const raw = content
    .slice(start + OPEN.length, end)
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;

  const title = str(d.title).slice(0, 200);
  const ingredients = Array.isArray(d.ingredients) ? d.ingredients.flatMap(toIngredient) : [];
  const steps = Array.isArray(d.steps) ? d.steps.flatMap(toStep) : [];
  if (!title || ingredients.length === 0 || steps.length === 0) return null;

  const servings = num(d.servings);
  return {
    title,
    description: str(d.description),
    servings: servings && servings > 0 ? Math.round(servings) : 4,
    prepTime: minutes(d.prepTime),
    cookTime: minutes(d.cookTime),
    categoryIds: toCategoryIds(d.categories, categories),
    ingredients,
    steps,
  };
}
