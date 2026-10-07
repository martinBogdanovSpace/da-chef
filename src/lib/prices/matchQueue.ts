import { after } from "next/server";
import { itemKey } from "@/lib/storeSections";
import { matchDeals, matchIngredients } from "./matcher";

// A name tried this recently isn't tried again, so a page that refreshes every few seconds
// doesn't keep asking the AI about names it couldn't answer.
const RETRY_AFTER_MS = 60_000;

const running = new Set<string>(); // households with a matching job
const queued = new Map<string, Set<string>>(); // household -> names waiting for that job
const lastTried = new Map<string, number>(); // "household|name" -> time

// Matches the household's ingredient names to store products after the response has been sent.
// One job per household (per server instance) works through the queue; names asked for while it
// runs are added to it. `now` skips the retry pause (e.g. right after generating a list).
export function scheduleMatching(householdId: string, names: string[], { now = false } = {}) {
  const time = Date.now();
  const fresh = [...new Set(names.map(itemKey).filter(Boolean))].filter(
    (name) => now || time - (lastTried.get(`${householdId}|${name}`) ?? 0) >= RETRY_AFTER_MS
  );
  if (fresh.length === 0) return;

  const queue = queued.get(householdId) ?? new Set<string>();
  fresh.forEach((name) => queue.add(name));
  queued.set(householdId, queue);
  if (running.has(householdId)) return; // the running job picks them up

  running.add(householdId);
  after(async () => {
    try {
      for (;;) {
        const batch = [...(queued.get(householdId) ?? [])];
        queued.delete(householdId);
        if (batch.length === 0) break;
        for (const name of batch) lastTried.set(`${householdId}|${name}`, Date.now());
        await matchIngredients(householdId, batch);
        await matchDeals(householdId, batch);
      }
    } catch (err) {
      console.error("Ingredient matching failed", err);
    } finally {
      running.delete(householdId);
    }
  });
}
