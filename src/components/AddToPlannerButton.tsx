"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { CalendarPlus, Check, Plus } from "lucide-react";
import { addLeftoversNextDay, addRecipeToDay, removeMealPlanEntry } from "@/app/(app)/planner/actions";
import { useT } from "@/lib/i18n/client";
import { getWeekStart, weekStartParam } from "@/lib/week";
import { Sheet } from "@/components/Sheet";

export type PlannerWeek = {
  weekStartIso: string;
  days: { dayOfWeek: number; shortName: string; dayNumber: number }[];
  doneDays: number[];
  // What's planned already, so the sheet shows it and avoids surprises.
  entries: { dayOfWeek: number; slot: number; title: string; recipeId: string }[];
};

type Props = {
  recipeId: string;
  breakfast: boolean; // in the breakfast category: suggest the breakfast slot
  weeks: PlannerWeek[]; // this week and next
};

type Added = { ids: string[]; weekStartIso: string; label: string };

const SLOTS = [0, 1, 2];
const noopSubscribe = () => () => {};

// The viewer's own today as a week start and day, read from the browser's clock only.
function localToday(): string {
  const now = new Date();
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  return `${weekStartParam(getWeekStart(today))}:${(now.getDay() + 6) % 7}`;
}

export function AddToPlannerButton({ recipeId, breakfast, weeks }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [weekIndex, setWeekIndex] = useState(0);
  const [leftovers, setLeftovers] = useState(false);
  const [added, setAdded] = useState<Added | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const today = useSyncExternalStore(noopSubscribe, localToday, () => null);

  // The confirmation goes away on its own after a while.
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      setMessage(null);
      setAdded(null);
    }, 7000);
    return () => clearTimeout(timer);
  }, [message]);

  const week = weeks[weekIndex];
  const [todayWeek, todayDay] = today ? today.split(":") : [null, null];
  // Done days and days already gone can't take new meals, as in the planner.
  const isClosed = (w: PlannerWeek, day: number) =>
    w.doneDays.includes(day) ||
    (todayWeek !== null && (w.weekStartIso < todayWeek || (w.weekStartIso === todayWeek && day < Number(todayDay))));
  const mealsIn = (w: PlannerWeek, day: number, slot: number) =>
    w.entries.filter((e) => e.dayOfWeek === day && e.slot === slot);

  // Suggest the first open, empty breakfast or dinner from today on.
  const preferredSlot = breakfast ? 0 : 2;
  const suggested = week.days.find(
    (d) => !isClosed(week, d.dayOfWeek) && mealsIn(week, d.dayOfWeek, preferredSlot).length === 0
  )?.dayOfWeek;

  const alreadyPlanned = week.entries
    .filter((e) => e.recipeId === recipeId)
    .map((e) => `${t.planner.days[e.dayOfWeek].toLocaleLowerCase()}, ${t.planner.slots[e.slot].toLocaleLowerCase()}`);

  function add(day: number, slot: number) {
    const target = week;
    const withLeftovers = leftovers && day < 6 && !isClosed(target, day + 1);
    startTransition(async () => {
      try {
        const entry = await addRecipeToDay(target.weekStartIso, day, slot, recipeId);
        const ids = [entry.id];
        if (withLeftovers) ids.push((await addLeftoversNextDay(entry.id)).id);
        const label = `${t.planner.days[day].toLocaleLowerCase()}, ${t.planner.slots[slot].toLocaleLowerCase()}`;
        setAdded({ ids, weekStartIso: target.weekStartIso, label });
        setMessage(withLeftovers ? t.addToPlan.addedWithLeftovers(label) : t.addToPlan.added(label));
        setOpen(false);
      } catch {
        setMessage(t.common.somethingWrong);
      }
    });
  }

  function undo() {
    if (!added) return;
    const { ids } = added;
    setAdded(null);
    startTransition(async () => {
      try {
        for (const id of [...ids].reverse()) await removeMealPlanEntry(id);
        setMessage(t.addToPlan.undone);
      } catch {
        setMessage(t.common.somethingWrong);
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-[14px] bg-ember text-base font-semibold text-cream hover:bg-ember-dark"
      >
        <CalendarPlus className="h-5 w-5" />
        {t.addToPlan.button}
      </button>

      {open && (
        <Sheet title={t.addToPlan.button} onClose={() => !pending && setOpen(false)}>
          <div role="tablist" aria-label={t.planner.week} className="grid grid-cols-2 rounded-2xl bg-cream-300 p-1">
            {weeks.map((w, index) => (
              <button
                key={w.weekStartIso}
                type="button"
                role="tab"
                aria-selected={index === weekIndex}
                onClick={() => setWeekIndex(index)}
                className={`h-10 rounded-xl text-sm font-semibold ${
                  index === weekIndex ? "bg-surface shadow-[0_1px_3px_rgba(71,14,2,0.10)]" : "text-subtle"
                }`}
              >
                {index === 0 ? t.planner.thisWeek : t.addToPlan.nextWeek}
              </button>
            ))}
          </div>

          {alreadyPlanned.length > 0 && (
            <p className="mt-3 text-sm text-subtle">{t.addToPlan.already(alreadyPlanned.join(" · "))}</p>
          )}

          <div className="mt-3 grid grid-cols-[48px_repeat(3,minmax(0,1fr))] gap-x-1.5 pb-1.5 text-xs text-subtle">
            <span />
            {SLOTS.map((slot) => (
              <span key={slot} className="px-1">
                {t.planner.slots[slot]}
              </span>
            ))}
          </div>
          <ul>
            {week.days.map((day) => {
              const closed = isClosed(week, day.dayOfWeek);
              const isToday = week.weekStartIso === todayWeek && day.dayOfWeek === Number(todayDay);
              return (
                <li
                  key={day.dayOfWeek}
                  className={`grid grid-cols-[48px_repeat(3,minmax(0,1fr))] items-stretch gap-1.5 border-t border-line py-1.5 ${
                    closed ? "opacity-45" : ""
                  }`}
                >
                  <span className="flex flex-col justify-center">
                    <span className={`text-[11px] font-semibold tracking-wide ${isToday ? "text-ember" : "text-subtle"}`}>
                      {day.shortName}
                    </span>
                    <span className={`font-serif text-xl font-medium leading-none ${isToday ? "text-ember" : ""}`}>
                      {day.dayNumber}
                    </span>
                  </span>
                  {SLOTS.map((slot) => {
                    const meals = mealsIn(week, day.dayOfWeek, slot);
                    const isSuggested = suggested === day.dayOfWeek && slot === preferredSlot;
                    const label = `${t.planner.days[day.dayOfWeek]}, ${t.planner.slots[slot].toLocaleLowerCase()}`;
                    return (
                      <button
                        key={slot}
                        type="button"
                        disabled={closed || pending}
                        onClick={() => add(day.dayOfWeek, slot)}
                        aria-label={`${t.addToPlan.addTo(label)}${meals.length ? `, ${meals.map((m) => m.title).join(", ")}` : ""}`}
                        className={`flex min-h-12 flex-col items-start justify-center rounded-xl border px-2 py-1.5 text-left transition disabled:cursor-not-allowed ${
                          isSuggested
                            ? "border-ember bg-ember-50"
                            : "border-line bg-surface hover:border-line-strong enabled:hover:bg-cream-200"
                        }`}
                      >
                        {meals.length > 0 ? (
                          <span className="line-clamp-2 text-xs leading-tight text-subtle">
                            {meals.map((m) => m.title).join(", ")}
                          </span>
                        ) : (
                          <Plus className={`h-4 w-4 ${isSuggested ? "text-ember" : "text-faint"}`} strokeWidth={2.25} />
                        )}
                      </button>
                    );
                  })}
                </li>
              );
            })}
          </ul>

          <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
            <input
              type="checkbox"
              checked={leftovers}
              onChange={(e) => setLeftovers(e.target.checked)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="flex h-[26px] w-[26px] items-center justify-center rounded-lg border-2 border-[#b8a898] text-cream peer-checked:border-ember peer-checked:bg-ember peer-focus-visible:ring-2 peer-focus-visible:ring-ember/40"
            >
              {leftovers && <Check className="h-[15px] w-[15px]" strokeWidth={2.75} />}
            </span>
            {t.addToPlan.leftovers}
          </label>
          <p className="mt-1 text-xs text-subtle">{t.addToPlan.hint}</p>
        </Sheet>
      )}

      {message && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-md items-center gap-3 rounded-[14px] bg-ink px-4 py-3 text-[15px] text-cream shadow-[0_6px_18px_rgba(42,23,18,0.25)] md:bottom-8"
        >
          <span className="flex-1">{message}</span>
          {added && (
            <>
              <Link
                href={`/planner?week=${added.weekStartIso}`}
                className="shrink-0 text-sm font-semibold text-chef-100 underline-offset-2 hover:underline"
              >
                {t.addToPlan.view}
              </Link>
              <button
                type="button"
                onClick={undo}
                disabled={pending}
                className="shrink-0 text-sm font-semibold text-chef-100 underline-offset-2 hover:underline"
              >
                {t.addToPlan.undo}
              </button>
            </>
          )}
        </div>
      )}
    </>
  );
}
