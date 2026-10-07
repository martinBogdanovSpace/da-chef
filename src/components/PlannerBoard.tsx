"use client";

import { useId, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import {
  DndContext,
  DragOverlay,
  type DragEndEvent,
  type DragStartEvent,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  BookOpen,
  CalendarRange,
  CircleCheck,
  Dices,
  GripVertical,
  Plus,
  Repeat,
  Replace,
  Shuffle,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import {
  addLeftoversNextDay,
  addRecipeToDay,
  moveMealPlanEntry,
  planWeekWithAi,
  randomizeDay,
  randomizeWeek,
  removeMealPlanEntry,
  replaceMealPlanEntry,
  setDayDone,
  setLeftover,
  type PlannedEntry,
  type RandomResult,
} from "@/app/(app)/planner/actions";
import { useT } from "@/lib/i18n/client";
import { BREAKFAST, SLOTS, DEFAULT_RANDOM_OPTIONS, parseRandomOptions, type RandomOptions } from "@/lib/mealRandom";
import { getWeekStart, weekStartParam } from "@/lib/week";
import { Sheet } from "@/components/Sheet";
import { RandomMenuSheet, WeekMenuSheet, type TemplateSummary } from "@/components/PlannerMenus";
import { RecipePicker, type PlannerRecipe } from "@/components/RecipePicker";
import type { CategoryOption } from "@/lib/categories";
import { formatEuro, type RecipeCost } from "@/lib/prices/pricing";

// Which day of the shown week is "today" in the viewer's own timezone, or null if it's another week.
function todayInWeek(weekStartIso: string): number | null {
  const now = new Date();
  const localToday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  if (weekStartParam(getWeekStart(localToday)) !== weekStartIso) return null;
  return (now.getDay() + 6) % 7;
}

// Whether the shown week is before, at or after the viewer's current week.
function weekRelation(weekStartIso: string): "past" | "current" | "future" {
  const now = new Date();
  const current = weekStartParam(getWeekStart(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))));
  return weekStartIso < current ? "past" : weekStartIso > current ? "future" : "current";
}

const noopSubscribe = () => () => {};

const OPTIONS_STORAGE_KEY = "dachef.randomOptions";

// Remembered per browser; only read in event handlers and the (initially closed) sheet,
// so the server render never depends on it.
function loadRandomOptions(): RandomOptions {
  if (typeof window === "undefined") return DEFAULT_RANDOM_OPTIONS;
  try {
    const stored = window.localStorage.getItem(OPTIONS_STORAGE_KEY);
    return stored ? parseRandomOptions(JSON.parse(stored)) : DEFAULT_RANDOM_OPTIONS;
  } catch {
    return DEFAULT_RANDOM_OPTIONS;
  }
}

function saveRandomOptions(options: RandomOptions) {
  try {
    window.localStorage.setItem(OPTIONS_STORAGE_KEY, JSON.stringify(options));
  } catch {
    // Storage can be unavailable (private mode); the options just won't be remembered.
  }
}

type Recipe = PlannerRecipe;
type Cell = { dayOfWeek: number; slot: number };
// The meal the recipe picker is choosing for; with replaceId it swaps that planned meal's recipe.
type PickerTarget = Cell & { replaceId?: string };

// The slider only holds a few quick picks; any recipe can be added from the picker.
const QUICK_PICKS = 12;

// Favourites first, then the most recently cooked: likely what the household plans most.
function quickPicks(recipes: Recipe[]): Recipe[] {
  return [...recipes]
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || (b.lastCookedAt ?? 0) - (a.lastCookedAt ?? 0))
    .slice(0, QUICK_PICKS);
}
type DragData = { recipe: Recipe } | { entry: PlannedEntry; title: string };

type Props = {
  weekStartIso: string;
  days: { dayOfWeek: number; name: string; dateLabel: string }[];
  recipes: Recipe[];
  categories: CategoryOption[];
  templates: TemplateSummary[];
  initialEntries: PlannedEntry[];
  // Days marked as done: locked, and left out of the shopping list.
  initialDoneDays: number[];
  // Estimated cost of each recipe as cooked (null when not priced yet).
  costs: Record<string, RecipeCost | null>;
};

// What the planned meals cost: leftovers are free (paid for when cooked).
function mealsCost(entries: PlannedEntry[], costs: Record<string, RecipeCost | null>) {
  let total = 0;
  let complete = true;
  let priced = 0;
  for (const entry of entries) {
    if (entry.isLeftover) continue;
    const cost = costs[entry.recipeId];
    if (!cost) {
      complete = false;
      continue;
    }
    total += cost.total;
    priced++;
    if (cost.priced < cost.counted) complete = false;
  }
  return { total, complete, priced };
}

export function PlannerBoard({
  weekStartIso,
  days,
  recipes,
  categories,
  templates,
  initialEntries,
  initialDoneDays,
  costs,
}: Props) {
  const t = useT();
  const [entries, setEntries] = useState(initialEntries);
  const [doneDays, setDoneDays] = useState(() => new Set(initialDoneDays));
  const [dragTitle, setDragTitle] = useState<string | null>(null);
  const [openEntryId, setOpenEntryId] = useState<string | null>(null);
  const [menu, setMenu] = useState<"random" | "week" | null>(null);
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [storedOptions, setOptions] = useState(loadRandomOptions);
  // A remembered category filter may point at a category that has since been deleted.
  const options = categories.some((c) => c.id === storedOptions.categoryId)
    ? storedOptions
    : { ...storedOptions, categoryId: null };
  const [isPending, startTransition] = useTransition();
  // Stable across server and client, so dnd-kit's generated aria ids hydrate cleanly.
  const dndId = useId();
  // Read from the browser's clock only; the server render has no "today" to avoid timezone mismatches.
  const today = useSyncExternalStore(
    noopSubscribe,
    () => todayInWeek(weekStartIso),
    () => null
  );
  const relation = useSyncExternalStore(
    noopSubscribe,
    () => weekRelation(weekStartIso),
    () => null
  );
  // A day can be marked done once it has started: any day of a past week, or today and before.
  const hasStarted = (dayOfWeek: number) =>
    relation === "past" || (relation === "current" && today !== null && dayOfWeek <= today);

  const titleById = useMemo(() => new Map(recipes.map((r) => [r.id, r.title])), [recipes]);
  const titleOf = (recipeId: string) => titleById.get(recipeId) ?? t.planner.recipeFallback;
  const openEntry = entries.find((e) => e.id === openEntryId) ?? null;
  const picks = useMemo(() => quickPicks(recipes), [recipes]);
  const plannedIds = useMemo(() => new Set(entries.map((e) => e.recipeId)), [entries]);
  const breakfastCategoryId = categories.find((c) => c.isBreakfast)?.id ?? null;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } })
  );

  function updateOptions(next: RandomOptions) {
    setOptions(next);
    saveRandomOptions(next);
  }

  // Runs a server action; on failure restores the previous entries and shows an error.
  function run(action: () => Promise<void>, previous = entries) {
    setNotice(null);
    startTransition(async () => {
      try {
        await action();
      } catch {
        setEntries(previous);
        setNotice(t.common.somethingWrong);
      }
    });
  }

  function applyRandomResult(result: RandomResult) {
    setEntries(result.entries);
    if (result.unfilled > 0) setNotice(t.planner.unfilled(result.unfilled));
  }

  function handleDragStart(event: DragStartEvent) {
    const data = event.active.data.current as DragData | undefined;
    setDragTitle(data ? ("recipe" in data ? data.recipe.title : data.title) : null);
  }

  function handleDragEnd(event: DragEndEvent) {
    setDragTitle(null);
    const data = event.active.data.current as DragData | undefined;
    const target = event.over?.data.current as Cell | undefined;
    if (!data || !target) return;
    const { dayOfWeek, slot } = target;
    if (doneDays.has(dayOfWeek)) return;

    if ("recipe" in data) {
      addEntry(dayOfWeek, slot, data.recipe.id);
      return;
    }

    const { entry } = data;
    if (entry.dayOfWeek === dayOfWeek && entry.slot === slot) return;
    const previous = entries;
    // Moved entries go to the end of their new slot, like on the server.
    setEntries([...entries.filter((e) => e.id !== entry.id), { ...entry, dayOfWeek, slot }]);
    run(async () => {
      const moved = await moveMealPlanEntry(entry.id, dayOfWeek, slot);
      setEntries((current) => current.map((e) => (e.id === moved.id ? moved : e)));
    }, previous);
  }

  function addEntry(dayOfWeek: number, slot: number, recipeId: string) {
    const tempId = `temp-${Date.now()}`;
    const previous = entries;
    setEntries([...entries, { id: tempId, dayOfWeek, slot, recipeId, isLeftover: false }]);
    run(async () => {
      const saved = await addRecipeToDay(weekStartIso, dayOfWeek, slot, recipeId);
      setEntries((current) => current.map((e) => (e.id === tempId ? saved : e)));
    }, previous);
  }

  function handlePick(recipeId: string) {
    if (!picker) return;
    const { dayOfWeek, slot, replaceId } = picker;
    setPicker(null);
    if (!replaceId) {
      addEntry(dayOfWeek, slot, recipeId);
      return;
    }
    const previous = entries;
    setEntries(entries.map((e) => (e.id === replaceId ? { ...e, recipeId, isLeftover: false } : e)));
    run(async () => {
      await replaceMealPlanEntry(replaceId, recipeId);
    }, previous);
  }

  function handleRemove(id: string) {
    const previous = entries;
    setEntries(entries.filter((e) => e.id !== id));
    setOpenEntryId(null);
    run(() => removeMealPlanEntry(id), previous);
  }

  function handleLeftoversNextDay(id: string) {
    setOpenEntryId(null);
    run(async () => {
      const leftover = await addLeftoversNextDay(id);
      setEntries((current) => [...current, leftover]);
    });
  }

  function handleToggleLeftover(entry: PlannedEntry) {
    const previous = entries;
    setEntries(entries.map((e) => (e.id === entry.id ? { ...e, isLeftover: !e.isLeftover } : e)));
    setOpenEntryId(null);
    run(async () => {
      await setLeftover(entry.id, !entry.isLeftover);
    }, previous);
  }

  function handleToggleDone(dayOfWeek: number) {
    const done = !doneDays.has(dayOfWeek);
    const previous = doneDays;
    const next = new Set(doneDays);
    if (done) next.add(dayOfWeek);
    else next.delete(dayOfWeek);
    setDoneDays(next);
    setNotice(null);
    startTransition(async () => {
      try {
        await setDayDone(weekStartIso, dayOfWeek, done);
      } catch {
        setDoneDays(previous);
        setNotice(t.common.somethingWrong);
      }
    });
  }

  function handleRandomizeDay(dayOfWeek: number) {
    run(async () => applyRandomResult(await randomizeDay(weekStartIso, dayOfWeek, options)));
  }

  // Returns an error to show in the sheet, or null once the plan is applied (and the sheet closed).
  async function handlePlanAi(wish: string): Promise<string | null> {
    setNotice(null);
    try {
      const result = await planWeekWithAi(weekStartIso, wish, options);
      if ("error" in result) return t.planner.aiErrors[result.error];
      applyRandomResult(result);
      setMenu(null);
      return null;
    } catch {
      return t.common.somethingWrong;
    }
  }

  function handleFillWeek() {
    setMenu(null);
    run(async () => applyRandomResult(await randomizeWeek(weekStartIso, options)));
  }

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDragTitle(null)}
    >
      <div className="sticky top-0 z-20 -mx-4 border-b border-line bg-cream/95 px-4 pb-3 pt-3 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-xs font-semibold uppercase tracking-wide text-subtle">
            {t.planner.dragHint}
          </p>
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              onClick={() => setMenu("random")}
              disabled={isPending}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-terracotta hover:bg-terracotta-50 disabled:opacity-50"
            >
              <Shuffle className="h-3.5 w-3.5" />
              {t.planner.randomize}
            </button>
            <button
              type="button"
              onClick={() => setMenu("week")}
              disabled={isPending}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-forest hover:bg-forest-50 disabled:opacity-50"
            >
              <CalendarRange className="h-3.5 w-3.5" />
              {t.planner.weekMenu}
            </button>
          </div>
        </div>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {picks.map((recipe) => (
            <DraggableRecipeChip key={recipe.id} recipe={recipe} />
          ))}
        </div>
      </div>

      {notice && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-terracotta-200 bg-terracotta-50 px-3 py-2 text-sm text-terracotta-dark">
          <p className="flex-1">{notice}</p>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label={t.planner.close}
            className="rounded p-0.5 hover:bg-terracotta-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <WeekCost entries={entries} costs={costs} />

      <div className="mt-4 space-y-3">
        {days.map((day) => (
          <DayCard
            key={day.dayOfWeek}
            dayOfWeek={day.dayOfWeek}
            name={day.name}
            dateLabel={day.dateLabel}
            isToday={today === day.dayOfWeek}
            done={doneDays.has(day.dayOfWeek)}
            canToggleDone={doneDays.has(day.dayOfWeek) || hasStarted(day.dayOfWeek)}
            onToggleDone={() => handleToggleDone(day.dayOfWeek)}
            entries={entries.filter((e) => e.dayOfWeek === day.dayOfWeek)}
            costs={costs}
            titleOf={titleOf}
            dragging={dragTitle !== null}
            disabled={isPending}
            onOpen={setOpenEntryId}
            onRemove={handleRemove}
            onRandomize={() => handleRandomizeDay(day.dayOfWeek)}
            onAdd={(slot) => setPicker({ dayOfWeek: day.dayOfWeek, slot })}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={null}>
        {dragTitle ? <ChipBody title={dragTitle} floating /> : null}
      </DragOverlay>

      {openEntry && (
        <Sheet
          title={titleOf(openEntry.recipeId)}
          subtitle={`${days[openEntry.dayOfWeek].name} · ${t.planner.slots[openEntry.slot]}${
            openEntry.isLeftover ? ` · ${t.planner.leftovers}` : ""
          }`}
          onClose={() => setOpenEntryId(null)}
        >
          <div className="space-y-2">
            <Link href={`/recipes/${openEntry.recipeId}`} className={sheetActionClass}>
              <BookOpen className="h-5 w-5 text-forest" />
              {t.planner.openRecipe}
            </Link>
            {/* A done day is locked: its meals can only be looked at. */}
            {!doneDays.has(openEntry.dayOfWeek) && (
              <>
                {!openEntry.isLeftover && openEntry.dayOfWeek < 6 && !doneDays.has(openEntry.dayOfWeek + 1) && (
                  <button
                    type="button"
                    onClick={() => handleLeftoversNextDay(openEntry.id)}
                    className={sheetActionClass}
                  >
                    <Repeat className="h-5 w-5 text-forest" />
                    {t.planner.leftoversNextDay}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPicker({ dayOfWeek: openEntry.dayOfWeek, slot: openEntry.slot, replaceId: openEntry.id });
                    setOpenEntryId(null);
                  }}
                  className={sheetActionClass}
                >
                  <Replace className="h-5 w-5 text-forest" />
                  {t.planner.replaceRecipe}
                </button>
                <button type="button" onClick={() => handleToggleLeftover(openEntry)} className={sheetActionClass}>
                  {openEntry.isLeftover ? (
                    <Undo2 className="h-5 w-5 text-forest" />
                  ) : (
                    <Repeat className="h-5 w-5 text-forest" />
                  )}
                  {openEntry.isLeftover ? t.planner.unmarkLeftover : t.planner.markLeftover}
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(openEntry.id)}
                  className={`${sheetActionClass} text-terracotta-dark`}
                >
                  <Trash2 className="h-5 w-5" />
                  {t.planner.removeFromDay}
                </button>
              </>
            )}
          </div>
          <p className="mt-3 text-xs text-subtle">
            {doneDays.has(openEntry.dayOfWeek) ? t.planner.doneHint : t.planner.leftoverHint}
          </p>
        </Sheet>
      )}

      {picker && (
        <RecipePicker
          title={picker.replaceId ? t.planner.replaceRecipe : t.planner.pickRecipe}
          subtitle={`${days[picker.dayOfWeek].name} · ${t.planner.slots[picker.slot]}`}
          recipes={recipes}
          categories={categories}
          costs={costs}
          plannedIds={plannedIds}
          initialCategoryId={picker.slot === BREAKFAST ? breakfastCategoryId : null}
          onPick={handlePick}
          onClose={() => setPicker(null)}
        />
      )}

      {menu === "random" && (
        <RandomMenuSheet
          options={options}
          categories={categories}
          onChange={updateOptions}
          onFill={handleFillWeek}
          onPlanAi={handlePlanAi}
          onClose={() => setMenu(null)}
        />
      )}
      {menu === "week" && (
        <WeekMenuSheet
          weekStartIso={weekStartIso}
          hasEntries={entries.length > 0}
          templates={templates}
          onEntries={(next) => {
            setEntries(next);
            setMenu(null);
          }}
          onError={() => setNotice(t.common.somethingWrong)}
          onClose={() => setMenu(null)}
        />
      )}
    </DndContext>
  );
}

const sheetActionClass =
  "flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-left text-[15px] font-medium text-ink-soft hover:bg-cream";

function ChipBody({ title, floating = false }: { title: string; floating?: boolean }) {
  return (
    <span
      className={`flex items-center gap-1.5 whitespace-nowrap rounded-full border bg-surface py-2 pl-2 pr-3.5 text-sm font-medium text-ink-soft ${
        floating
          ? "border-terracotta-300 shadow-lg ring-2 ring-terracotta-200"
          : "border-line shadow-sm"
      }`}
    >
      <GripVertical className="h-4 w-4 text-faint" />
      {title}
    </span>
  );
}

function DraggableRecipeChip({ recipe }: { recipe: Recipe }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `recipe-${recipe.id}`,
    data: { recipe } satisfies DragData,
  });

  return (
    <button
      type="button"
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`shrink-0 cursor-grab select-none active:cursor-grabbing ${isDragging ? "opacity-40" : ""}`}
    >
      <ChipBody title={recipe.title} />
    </button>
  );
}

type DayCardProps = {
  dayOfWeek: number;
  name: string;
  dateLabel: string;
  isToday: boolean;
  done: boolean;
  canToggleDone: boolean;
  entries: PlannedEntry[];
  costs: Record<string, RecipeCost | null>;
  titleOf: (recipeId: string) => string;
  dragging: boolean;
  disabled: boolean;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
  onRandomize: () => void;
  onToggleDone: () => void;
  onAdd: (slot: number) => void;
};

function WeekCost({ entries, costs }: { entries: PlannedEntry[]; costs: Record<string, RecipeCost | null> }) {
  const t = useT();
  const week = mealsCost(entries, costs);
  if (week.priced === 0) return null;
  return (
    <div className="mt-3 rounded-2xl bg-forest-50 px-4 py-3">
      <p className="font-serif text-lg font-semibold text-forest">
        {t.planner.weekCost(formatEuro(week.total, t.meta.intlLocale))}
      </p>
      <p className="mt-0.5 text-xs text-subtle">
        {t.planner.weekCostHint}
        {!week.complete && ` ${t.planner.costIncomplete}`}
      </p>
    </div>
  );
}

function DayCard({
  dayOfWeek,
  name,
  dateLabel,
  isToday,
  done,
  canToggleDone,
  entries,
  costs,
  titleOf,
  dragging,
  disabled,
  onOpen,
  onRemove,
  onRandomize,
  onToggleDone,
  onAdd,
}: DayCardProps) {
  const t = useT();
  const day = mealsCost(entries, costs);

  return (
    <div
      className={`rounded-2xl border px-4 pb-2 pt-3 ${
        done
          ? "border-line bg-cream-200/60"
          : `bg-surface shadow-[0_1px_3px_rgba(60,45,25,0.06)] ${isToday ? "border-forest ring-1 ring-forest" : "border-line"}`
      }`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-baseline gap-2">
          <p className={`font-serif text-lg font-semibold ${done ? "text-muted" : "text-ink"}`}>{name}</p>
          <p className="text-xs font-medium text-subtle">{dateLabel}</p>
          {done ? (
            <span className="self-center rounded-full bg-forest-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-forest">
              {t.planner.done}
            </span>
          ) : (
            isToday && (
              <span className="self-center rounded-full bg-forest px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-cream">
                {t.planner.today}
              </span>
            )
          )}
        </div>
        <div className="flex items-center gap-1">
          {day.priced > 0 && (
            <span className="text-xs font-semibold tabular-nums text-forest">
              {t.planner.dayCost(formatEuro(day.total, t.meta.intlLocale))}
            </span>
          )}
          {!done && (
            <button
              type="button"
              onClick={onRandomize}
              disabled={disabled}
              title={t.planner.randomizeDay}
              aria-label={t.planner.randomizeDay}
              className="rounded-lg p-1.5 text-subtle hover:bg-cream-200 hover:text-ink-soft disabled:opacity-40"
            >
              <Dices className="h-4 w-4" />
            </button>
          )}
          {canToggleDone && (
            <button
              type="button"
              onClick={onToggleDone}
              disabled={disabled}
              aria-pressed={done}
              title={done ? t.planner.reopenDay : t.planner.markDone}
              aria-label={done ? t.planner.reopenDay : t.planner.markDone}
              className={`rounded-lg p-1.5 disabled:opacity-40 ${
                done ? "text-forest hover:bg-forest-50" : "text-subtle hover:bg-cream-200 hover:text-forest"
              }`}
            >
              <CircleCheck className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-1 divide-y divide-line">
        {SLOTS.map((slot) => (
          <SlotRow
            key={slot}
            dayOfWeek={dayOfWeek}
            slot={slot}
            entries={entries.filter((e) => e.slot === slot)}
            titleOf={titleOf}
            dragging={dragging}
            locked={done}
            onOpen={onOpen}
            onRemove={onRemove}
            onAdd={() => onAdd(slot)}
          />
        ))}
      </div>
    </div>
  );
}

type SlotRowProps = {
  dayOfWeek: number;
  slot: number;
  entries: PlannedEntry[];
  titleOf: (recipeId: string) => string;
  dragging: boolean;
  locked: boolean; // the day is done: nothing can be dropped, moved or removed
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
};

function SlotRow({ dayOfWeek, slot, entries, titleOf, dragging, locked, onOpen, onRemove, onAdd }: SlotRowProps) {
  const t = useT();
  const { setNodeRef, isOver } = useDroppable({
    id: `cell-${dayOfWeek}-${slot}`,
    data: { dayOfWeek, slot } satisfies Cell,
    disabled: locked,
  });

  return (
    <div
      ref={setNodeRef}
      className={`-mx-2 flex items-start gap-3 rounded-lg px-2 py-2 transition ${
        isOver ? "bg-terracotta-50 ring-2 ring-terracotta-200" : ""
      }`}
    >
      <p className="w-[4.5rem] shrink-0 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-subtle">
        {t.planner.slots[slot]}
      </p>
      {entries.length === 0 ? (
        dragging || locked ? (
          <div
            className={`flex min-h-8 flex-1 items-center rounded-lg text-sm ${
              dragging && !locked ? "justify-center border border-dashed border-line-strong text-subtle" : "text-faint"
            }`}
          >
            {dragging && !locked ? t.planner.dropHere : "—"}
          </div>
        ) : (
          <button
            type="button"
            onClick={onAdd}
            aria-label={t.planner.addMealTo(t.planner.slots[slot])}
            className="flex min-h-8 flex-1 items-center gap-1 rounded-lg px-1 text-sm font-medium text-faint hover:bg-cream-200 hover:text-forest"
          >
            <Plus className="h-4 w-4" />
            {t.planner.addMeal}
          </button>
        )
      ) : (
        <ul className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {entries.map((entry) => (
            <PlannedChip
              key={entry.id}
              entry={entry}
              title={titleOf(entry.recipeId)}
              locked={locked}
              onOpen={() => onOpen(entry.id)}
              onRemove={() => onRemove(entry.id)}
            />
          ))}
          {!locked && (
            <li>
              <button
                type="button"
                onClick={onAdd}
                aria-label={t.planner.addMealTo(t.planner.slots[slot])}
                title={t.planner.addMealTo(t.planner.slots[slot])}
                className="flex h-7 w-7 items-center justify-center rounded-full text-faint ring-1 ring-line hover:bg-cream-200 hover:text-forest"
              >
                <Plus className="h-4 w-4" />
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

type PlannedChipProps = {
  entry: PlannedEntry;
  title: string;
  locked: boolean;
  onOpen: () => void;
  onRemove: () => void;
};

function PlannedChip({ entry, title, locked, onOpen, onRemove }: PlannedChipProps) {
  const t = useT();
  const saving = entry.id.startsWith("temp-");
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `entry-${entry.id}`,
    data: { entry, title } satisfies DragData,
    disabled: saving || locked,
  });

  return (
    <li
      ref={setNodeRef}
      className={`flex max-w-full items-center rounded-full text-sm font-medium ${
        locked
          ? "bg-cream text-muted ring-1 ring-line"
          : entry.isLeftover
            ? "border border-dashed border-line-strong bg-cream text-ink-soft"
            : "bg-terracotta-50 text-terracotta-dark ring-1 ring-terracotta-200"
      } ${isDragging ? "opacity-40" : ""} ${saving ? "opacity-60" : ""}`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={onOpen}
        disabled={saving}
        className={`flex min-w-0 touch-manipulation items-center gap-1 py-1.5 pl-3 text-left ${
          locked ? "pr-3" : "cursor-grab pr-1 active:cursor-grabbing"
        }`}
      >
        {entry.isLeftover && <Repeat className="h-3.5 w-3.5 shrink-0 text-subtle" aria-label={t.planner.leftovers} />}
        <span className="truncate">{title}</span>
      </button>
      {!locked && (
        <button
          type="button"
          onClick={onRemove}
          disabled={saving}
          aria-label={t.planner.removeFromDay}
          className="mr-1 rounded-full p-0.5 hover:bg-terracotta-100 disabled:opacity-40"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </li>
  );
}
