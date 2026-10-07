"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/session";
import { isLlmConfigured } from "@/lib/llm";
import { isRateLimited } from "@/lib/rateLimit";
import {
  findDuplicateNames,
  mergeIngredientNames,
  removeIngredientAlias,
  type DuplicateSuggestion,
} from "@/lib/ingredients/aliases";

export type DuplicatesResult = { suggestions: DuplicateSuggestion[] } | { error: "notConfigured" | "rateLimited" | "failed" };

// Ingredient names show up in recipes, the planner's costs and the shopping list.
function revalidateAll() {
  revalidatePath("/", "layout");
}

export async function findDuplicates(): Promise<DuplicatesResult> {
  const member = await requireMember();
  if (!isLlmConfigured()) return { error: "notConfigured" };
  if (await isRateLimited("ai", member.id)) return { error: "rateLimited" };
  try {
    return { suggestions: await findDuplicateNames(member.householdId) };
  } catch (err) {
    console.error("Finding duplicate ingredients failed", err);
    return { error: "failed" };
  }
}

// Merges several names into one, or renames one (a list of one).
export async function mergeIngredients(from: string[], to: string) {
  const member = await requireMember();
  if (!to.trim() || from.length === 0) return;
  await mergeIngredientNames(member.householdId, from, to);
  revalidateAll();
}

export async function removeAlias(alias: string) {
  const member = await requireMember();
  await removeIngredientAlias(member.householdId, alias);
  revalidateAll();
}
