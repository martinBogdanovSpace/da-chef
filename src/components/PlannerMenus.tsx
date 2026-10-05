"use client";

import { useState, useTransition } from "react";
import { CalendarPlus, Copy, Eraser, LoaderCircle, Shuffle, Sparkles, Trash2 } from "lucide-react";
import {
  applyWeekTemplate,
  clearWeek,
  copyPreviousWeek,
  deleteWeekTemplate,
  saveWeekTemplate,
  type PlannedEntry,
} from "@/app/(app)/planner/actions";
import { setBreakfastCategory } from "@/app/(app)/profile/categories/actions";
import { useT } from "@/lib/i18n/client";
import { SLOTS, BREAKFAST, type RandomOptions } from "@/lib/mealRandom";
import type { CategoryOption } from "@/lib/categories";
import { Sheet } from "@/components/Sheet";

export type TemplateSummary = { id: string; name: string; mealCount: number };

type RandomMenuProps = {
  options: RandomOptions;
  categories: CategoryOption[];
  onChange: (options: RandomOptions) => void;
  onFill: () => void;
  onPlanAi: (wish: string) => Promise<string | null>;
  onClose: () => void;
};

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-2 text-[15px] text-ink-soft">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-5 w-5 shrink-0 accent-forest"
      />
      {label}
    </label>
  );
}

const selectClass =
  "min-w-0 max-w-[55%] rounded-lg border border-line-strong bg-surface px-2 py-1.5 font-medium text-ink-soft focus:border-forest focus:outline-none";

export function RandomMenuSheet({ options, categories, onChange, onFill, onPlanAi, onClose }: RandomMenuProps) {
  const t = useT();
  const [wish, setWish] = useState("");
  const [planning, startPlanning] = useTransition();
  const [aiError, setAiError] = useState<string | null>(null);
  const [breakfastId, setBreakfastId] = useState(categories.find((c) => c.isBreakfast)?.id ?? "");
  const [, startTransition] = useTransition();

  function changeBreakfast(id: string) {
    setBreakfastId(id);
    startTransition(() => setBreakfastCategory(id || null));
  }

  function toggleSlot(slot: number) {
    const slots = options.slots.includes(slot)
      ? options.slots.filter((s) => s !== slot)
      : [...options.slots, slot].sort();
    // At least one meal has to stay selected.
    if (slots.length > 0) onChange({ ...options, slots });
  }

  return (
    <Sheet title={t.planner.randomTitle} subtitle={t.planner.randomHint} onClose={onClose}>
      <p className="text-xs font-semibold uppercase tracking-wide text-subtle">{t.planner.randomSlots}</p>
      <div className="mt-2 flex gap-2">
        {SLOTS.map((slot) => {
          const active = options.slots.includes(slot);
          return (
            <button
              key={slot}
              type="button"
              onClick={() => toggleSlot(slot)}
              aria-pressed={active}
              className={`flex-1 rounded-xl border py-2 text-sm font-semibold transition ${
                active
                  ? "border-forest bg-forest text-cream"
                  : "border-line-strong bg-surface text-ink-soft hover:bg-cream-200"
              }`}
            >
              {t.planner.slots[slot]}
            </button>
          );
        })}
      </div>

      <div className="mt-3">
        <Toggle
          checked={options.quickOnWeekdays}
          onChange={(quickOnWeekdays) => onChange({ ...options, quickOnWeekdays })}
          label={t.planner.quickOnWeekdays}
        />
        <Toggle
          checked={options.favoritesOnly}
          onChange={(favoritesOnly) => onChange({ ...options, favoritesOnly })}
          label={t.planner.favoritesOnly}
        />
        <Toggle
          checked={options.keepExisting}
          onChange={(keepExisting) => onChange({ ...options, keepExisting })}
          label={t.planner.keepExisting}
        />
      </div>

      {categories.length > 0 && (
        <div className="mt-2 space-y-2">
          <label className="flex items-center justify-between gap-3 text-[15px] text-ink-soft">
            {t.planner.onlyCategory}
            <select
              value={options.categoryId ?? ""}
              onChange={(e) => onChange({ ...options, categoryId: e.target.value || null })}
              className={selectClass}
            >
              <option value="">{t.planner.anyCategory}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          {options.slots.includes(BREAKFAST) && (
            <label className="flex items-center justify-between gap-3 text-[15px] text-ink-soft">
              {t.planner.breakfastCategory}
              <select value={breakfastId} onChange={(e) => changeBreakfast(e.target.value)} className={selectClass}>
                <option value="">{t.planner.noBreakfastCategory}</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={onFill}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-forest py-3 text-base font-semibold text-cream hover:bg-forest-dark"
      >
        <Shuffle className="h-4 w-4" />
        {t.planner.fillWeek}
      </button>

      <div className="mt-6 border-t border-line pt-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-subtle">{t.planner.aiTitle}</p>
        <textarea
          value={wish}
          onChange={(e) => setWish(e.target.value)}
          rows={2}
          maxLength={500}
          placeholder={t.planner.aiPlaceholder}
          aria-label={t.planner.aiTitle}
          className="mt-2 w-full rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-base text-ink placeholder:text-faint focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
        />
        <p className="mt-1 text-xs text-subtle">{t.planner.aiHint}</p>
        <button
          type="button"
          disabled={planning}
          onClick={() =>
            startPlanning(async () => {
              setAiError(null);
              setAiError(await onPlanAi(wish));
            })
          }
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-forest py-3 text-base font-semibold text-forest hover:bg-forest-50 disabled:opacity-60"
        >
          {planning ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {planning ? t.planner.aiPlanning : t.planner.aiPlan}
        </button>
        {aiError && <p className="mt-2 text-sm font-medium text-terracotta-dark">{aiError}</p>}
      </div>
    </Sheet>
  );
}

type WeekMenuProps = {
  weekStartIso: string;
  hasEntries: boolean;
  templates: TemplateSummary[];
  onEntries: (entries: PlannedEntry[]) => void;
  onError: () => void;
  onClose: () => void;
};

const actionClass =
  "flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-left text-[15px] font-medium text-ink-soft hover:bg-cream disabled:opacity-50";

export function WeekMenuSheet({ weekStartIso, hasEntries, templates, onEntries, onError, onClose }: WeekMenuProps) {
  const t = useT();
  const [name, setName] = useState("");
  const [isPending, startTransition] = useTransition();

  function run(action: () => Promise<void>) {
    startTransition(async () => {
      try {
        await action();
      } catch {
        onError();
      }
    });
  }

  function replaceWeek(load: () => Promise<PlannedEntry[]>) {
    if (hasEntries && !confirm(t.planner.confirmReplaceWeek)) return;
    run(async () => onEntries(await load()));
  }

  return (
    <Sheet title={t.planner.weekMenu} onClose={onClose}>
      <div className="space-y-2">
        <button
          type="button"
          disabled={isPending}
          onClick={() => replaceWeek(() => copyPreviousWeek(weekStartIso))}
          className={actionClass}
        >
          <Copy className="h-5 w-5 text-forest" />
          {t.planner.copyLastWeek}
        </button>
        <button
          type="button"
          disabled={isPending || !hasEntries}
          onClick={() => {
            if (!confirm(t.planner.confirmClearWeek)) return;
            run(async () => onEntries(await clearWeek(weekStartIso)));
          }}
          className={`${actionClass} text-terracotta-dark`}
        >
          <Eraser className="h-5 w-5" />
          {t.planner.clearWeek}
        </button>
      </div>

      <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-subtle">{t.planner.templates}</p>
      {templates.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{t.planner.noTemplates}</p>
      ) : (
        <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line">
          {templates.map((template) => (
            <li key={template.id} className="flex items-center gap-2 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-medium text-ink">{template.name}</p>
                <p className="text-xs text-subtle">{t.planner.templateMeals(template.mealCount)}</p>
              </div>
              <button
                type="button"
                disabled={isPending}
                onClick={() => replaceWeek(() => applyWeekTemplate(template.id, weekStartIso))}
                className="rounded-full bg-forest px-3 py-1.5 text-sm font-semibold text-cream hover:bg-forest-dark disabled:opacity-50"
              >
                {t.planner.applyTemplate}
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  if (!confirm(t.planner.confirmDeleteTemplate)) return;
                  run(() => deleteWeekTemplate(template.id));
                }}
                aria-label={t.planner.deleteTemplate}
                className="rounded-full p-2 text-terracotta-dark hover:bg-terracotta-50 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {hasEntries ? (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            run(async () => {
              await saveWeekTemplate(weekStartIso, name);
              setName("");
            });
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder={t.planner.templateNamePlaceholder}
            aria-label={t.planner.templateNamePlaceholder}
            className="min-w-0 flex-1 rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-base text-ink placeholder:text-faint focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
          />
          <button
            type="submit"
            disabled={isPending || !name.trim()}
            aria-label={t.planner.saveTemplate}
            title={t.planner.saveTemplate}
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-forest px-3 text-sm font-semibold text-cream hover:bg-forest-dark disabled:opacity-50"
          >
            <CalendarPlus className="h-4 w-4" />
            {t.planner.saveTemplate}
          </button>
        </form>
      ) : (
        <p className="mt-3 text-xs text-subtle">{t.planner.emptyWeekTemplate}</p>
      )}
    </Sheet>
  );
}
