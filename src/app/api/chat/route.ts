import { NextResponse } from "next/server";
import { isLlmConfigured, streamChat, type ChatMessage } from "@/lib/llm";
import { getDictionary } from "@/lib/i18n/server";
import { buildSystemPrompt, type ChatContext } from "@/lib/chatPrompt";
import { getCategories } from "@/lib/categories";
import { getOptionalMember } from "@/lib/session";
import { isRateLimited } from "@/lib/rateLimit";
import { prisma } from "@/lib/prisma";
import { ingredientLabel } from "@/lib/ingredients/normalize";
import { householdIngredientNames } from "@/lib/ingredients/aliases";

const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_DRAFT_LENGTH = 4000;
const MAX_COOKBOOK_LENGTH = 12000;

type Body = {
  messages?: { role?: string; content?: string }[];
  context?: { type?: unknown; draft?: unknown; recipeId?: unknown };
};

function quantityLine(i: { quantity: number; unit: string; name: string; note: string | null }) {
  const name = ingredientLabel(i.name, i.note);
  return i.quantity > 0 ? `- ${i.quantity} ${i.unit} ${name}`.replace(/\s+/g, " ") : `- ${name}`;
}

// One saved recipe, written out like the form's draft.
async function recipeText(householdId: string, recipeId: string): Promise<string | null> {
  const recipe = await prisma.recipe.findUnique({
    where: { id: recipeId },
    include: {
      ingredients: true,
      steps: { orderBy: { order: "asc" } },
      categories: { select: { name: true } },
    },
  });
  if (!recipe || recipe.householdId !== householdId) return null;
  return [
    `Title: ${recipe.title}`,
    recipe.description && `Description: ${recipe.description}`,
    `Servings: ${recipe.servings}`,
    recipe.prepTime != null && `Prep time: ${recipe.prepTime} min`,
    recipe.cookTime != null && `Cook time: ${recipe.cookTime} min`,
    recipe.categories.length > 0 && `Categories: ${recipe.categories.map((c) => c.name).join(", ")}`,
    "Ingredients:",
    ...recipe.ingredients.map(quantityLine),
    "Steps:",
    ...recipe.steps.map((s, n) => `${n + 1}. ${s.instruction}`),
  ]
    .filter(Boolean)
    .join("\n");
}

// The household's recipes, one line each, for "what can I cook" questions.
async function cookbookText(householdId: string): Promise<string> {
  const recipes = await prisma.recipe.findMany({
    where: { householdId },
    orderBy: [{ favorite: "desc" }, { updatedAt: "desc" }],
    include: { ingredients: { select: { name: true } }, categories: { select: { name: true } } },
  });
  let text = "";
  for (const r of recipes) {
    const minutes = (r.prepTime ?? 0) + (r.cookTime ?? 0);
    const line = [
      `- ${r.title}`,
      r.categories.length > 0 && `[${r.categories.map((c) => c.name).join(", ")}]`,
      minutes > 0 && `(${minutes} min)`,
      r.favorite && "(favourite)",
      `: ${r.ingredients.map((i) => i.name).join(", ")}`,
    ]
      .filter(Boolean)
      .join(" ");
    if (text.length + line.length > MAX_COOKBOOK_LENGTH) break;
    text += `${line}\n`;
  }
  return text;
}

export async function POST(req: Request) {
  const t = await getDictionary();
  const member = await getOptionalMember();
  if (!member) {
    return NextResponse.json({ error: t.chat.notAuthenticated }, { status: 401 });
  }
  if (!isLlmConfigured()) {
    return NextResponse.json({ error: t.chat.notConfigured }, { status: 503 });
  }
  if (await isRateLimited("chat", member.id)) {
    return NextResponse.json({ error: t.chat.rateLimited }, { status: 429 });
  }

  const body = (await req.json().catch(() => ({}))) as Body;
  const history: ChatMessage[] = (body.messages ?? [])
    .filter(
      (m): m is { role: "user" | "assistant"; content: string } =>
        (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim() !== ""
    )
    .slice(-MAX_MESSAGES)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_MESSAGE_LENGTH) }));

  if (history.length === 0 || history[history.length - 1].role !== "user") {
    return NextResponse.json({ error: t.chat.emptyQuestion }, { status: 400 });
  }

  const ctx = body.context ?? {};
  let context: { type: ChatContext["type"]; text: string };
  if (ctx.type === "recipe" && typeof ctx.recipeId === "string") {
    const text = await recipeText(member.householdId, ctx.recipeId);
    if (text === null) return NextResponse.json({ error: t.common.somethingWrong }, { status: 404 });
    context = { type: "recipe", text };
  } else if (ctx.type === "library") {
    context = { type: "library", text: await cookbookText(member.householdId) };
  } else {
    const draft = typeof ctx.draft === "string" ? ctx.draft.slice(0, MAX_DRAFT_LENGTH) : "";
    context = { type: "draft", text: draft };
  }

  const [categories, ingredientNames] = await Promise.all([
    getCategories(member.householdId),
    householdIngredientNames(member.householdId),
  ]);
  const system = buildSystemPrompt(t.meta.languageName, categories.map((c) => c.name), ingredientNames, context);

  try {
    const stream = await streamChat([{ role: "system", content: system }, ...history]);
    return new Response(stream, {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: t.chat.unavailable }, { status: 502 });
  }
}
