import { after } from "next/server";
import { matchIngredients } from "./matcher";

// Wait this long after a run before starting another for the same household, so a page that
// refreshes every few seconds doesn't keep asking the AI about names it couldn't answer.
const PAUSE_AFTER_RUN_MS = 60_000;

const running = new Set<string>();
const lastRun = new Map<string, number>();

// Matches the household's unmatched ingredient names after the response has been sent.
// At most one run per household at a time (per server instance).
export function scheduleMatching(householdId: string, names: string[], { now = false } = {}) {
  if (names.length === 0 || running.has(householdId)) return;
  if (!now && Date.now() - (lastRun.get(householdId) ?? 0) < PAUSE_AFTER_RUN_MS) return;

  running.add(householdId);
  after(async () => {
    try {
      await matchIngredients(householdId, names);
    } catch (err) {
      console.error("Ingredient matching failed", err);
    } finally {
      running.delete(householdId);
      lastRun.set(householdId, Date.now());
    }
  });
}
