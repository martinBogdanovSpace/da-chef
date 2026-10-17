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
  Check,
  ChevronLeft,
  ChevronRight,
  Dices,
  GripVertical,
  Plus,
  Repeat,
  Replace,
  ShoppingCart,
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
import { PendingButton } from "@/components/PendingButton";
import { generateAndOpenShoppingList } from "@/app/(app)/shopping-list/actions";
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
  rangeLabel: string;
  prevHref: string;
  nextHref: string;
  days: { dayOfWeek: number; name: string; shortName: string; dayNumber: number }[];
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
  rangeLabel,
  prevHref,
  nextHref,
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
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ember">
            {relation === "current" ? t.planner.thisWeek : t.planner.week}
          </p>
          <h1 className="mt-2 font-serif text-[34px] font-medium leading-[1.08] tracking-tight md:text-[40px]">
            {rangeLabel}
          </h1>
        </div>
        <div className="-mr-2.5 mt-3.5 flex shrink-0">
          <Link
            href={prevHref}
            aria-label={t.planner.prevWeek}
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-cream-200"
          >
            <ChevronLeft className="h-[22px] w-[22px]" strokeWidth={1.75} />
          </Link>
          <Link
            href={nextHref}
            aria-label={t.planner.nextWeek}
            className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-cream-200"
          >
            <ChevronRight className="h-[22px] w-[22px]" strokeWidth={1.75} />
          </Link>
        </div>
      </header>
      <WeekCost entries={entries} costs={costs} />

      <div className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] md:mx-0 md:px-0">
        <button type="button" onClick={() => setMenu("random")} disabled={isPending} className={toolClass}>
          <Shuffle className="h-4 w-4" strokeWidth={1.75} />
          {t.planner.randomize}
        </button>
        <button type="button" onClick={() => setMenu("week")} disabled={isPending} className={toolClass}>
          <CalendarRange className="h-4 w-4" strokeWidth={1.75} />
          {t.planner.weekMenu}
        </button>
      </div>

      {/* Quick picks to drag onto a meal; stays in reach while scrolling the week on a phone. */}
      <div className="sticky top-0 z-20 -mx-5 mt-4 border-y border-line bg-cream/95 px-5 py-2.5 backdrop-blur md:mx-0 md:rounded-2xl md:border md:px-3 lg:static">
        <p className="text-xs text-subtle">{t.planner.dragHint}</p>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
          {picks.map((recipe) => (
            <DraggableRecipeChip key={recipe.id} recipe={recipe} />
          ))}
        </div>
      </div>

      {notice && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-[14px] bg-ember-50 px-4 py-3 text-sm text-ink-soft"
        >
          <p className="flex-1">{notice}</p>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label={t.planner.close}
            className="-my-2 -mr-2 flex h-9 w-9 items-center justify-center rounded-full hover:bg-ember-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="mt-3 lg:mt-6 lg:grid lg:grid-cols-7 lg:grid-rows-[repeat(5,auto)] lg:border-y lg:border-line">
        {days.map((day) => (
          <DayCard
            key={day.dayOfWeek}
            dayOfWeek={day.dayOfWeek}
            name={day.name}
            shortName={day.shortName}
            dayNumber={day.dayNumber}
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

      <form
        action={generateAndOpenShoppingList.bind(null, weekStartIso)}
        className="sticky bottom-[calc(72px+env(safe-area-inset-bottom))] z-10 -mx-5 mt-4 border-t border-line bg-cream px-5 py-3 md:static md:mx-0 md:mt-7 md:flex md:items-center md:gap-6 md:border-0 md:px-0"
      >
        <PendingButton
          pendingLabel={t.planner.updatingList}
          className="flex h-[52px] w-full shrink-0 items-center justify-center gap-2.5 whitespace-nowrap rounded-[14px] bg-ember px-6 text-base font-semibold text-cream hover:bg-ember-dark disabled:opacity-60 md:w-auto"
        >
          <ShoppingCart className="h-5 w-5" />
          {t.planner.updateList}
        </PendingButton>
        <p className="mt-2 hidden text-sm text-subtle md:mt-0 md:block">{t.planner.updateListHint}</p>
      </form>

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
              <BookOpen className="h-5 w-5 text-ember" />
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
                    <Repeat className="h-5 w-5 text-ember" />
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
                  <Replace className="h-5 w-5 text-ember" />
                  {t.planner.replaceRecipe}
                </button>
                <button type="button" onClick={() => handleToggleLeftover(openEntry)} className={sheetActionClass}>
                  {openEntry.isLeftover ? (
                    <Undo2 className="h-5 w-5 text-ember" />
                  ) : (
                    <Repeat className="h-5 w-5 text-ember" />
                  )}
                  {openEntry.isLeftover ? t.planner.unmarkLeftover : t.planner.markLeftover}
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(openEntry.id)}
                  className={`${sheetActionClass} text-danger`}
                >
                  <Trash2 className="h-5 w-5" />
                  {t.planner.removeFromDay}
                </button>
              </>
            )}
          </div>
          <p className="mt-3 text-sm text-subtle">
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

const toolClass =
  "flex h-10 shrink-0 items-center gap-2 rounded-full border border-line-strong px-3.5 text-sm font-medium hover:bg-cream-200 disabled:opacity-50";

const sheetActionClass =
  "flex min-h-[52px] w-full items-center gap-3 rounded-[14px] border border-line bg-surface px-4 text-left text-[15px] font-medium text-ink-soft hover:bg-cream-200";

function ChipBody({ title, floating = false }: { title: string; floating?: boolean }) {
  return (
    <span
      className={`flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full border bg-surface pl-2 pr-3.5 font-serif text-[15px] font-medium ${
        floating ? "border-chef-300 shadow-lg ring-2 ring-chef-200" : "border-line-strong"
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
  shortName: string;
  dayNumber: number;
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
    <p className="mt-2.5 text-[15px] text-subtle" title={t.planner.weekCostHint}>
      {t.planner.weekCostShort(formatEuro(week.total, t.meta.intlLocale))}
      {!week.complete && ` · ${t.planner.costIncompleteShort}`}
    </p>
  );
}

function DoneToggle({ done, disabled, onToggle }: { done: boolean; disabled: boolean; onToggle: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={done}
      title={done ? t.planner.reopenDay : t.planner.markDone}
      aria-label={done ? t.planner.reopenDay : t.planner.markDone}
      className="-my-2 flex h-11 w-11 items-center justify-center disabled:opacity-40"
    >
      <span
        className={`flex h-7 w-7 items-center justify-center rounded-full ${
          done ? "bg-faint text-cream" : "border-[1.5px] border-[#b8a898] text-faint hover:border-ember hover:text-ember"
        }`}
      >
        <Check className="h-[15px] w-[15px]" strokeWidth={2.5} />
      </span>
    </button>
  );
}

function DayCard({
  dayOfWeek,
  name,
  shortName,
  dayNumber,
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
  const titles = entries.map((e) => titleOf(e.recipeId)).join(" · ");

  return (
    <>
      {/* On a phone a done day folds into one quiet line. */}
      {done && (
        <div className="grid min-h-[54px] grid-cols-[52px_minmax(0,1fr)_44px] items-center border-t border-line px-1 text-faint lg:hidden">
          <span className="text-[13px] font-semibold tracking-wide text-subtle">
            {shortName}{" "}
            <span className="font-serif text-[17px] font-medium tracking-normal">{dayNumber}</span>
          </span>
          <span className="truncate text-sm text-subtle">{titles || "—"}</span>
          <span className="flex justify-end">
            <DoneToggle done disabled={disabled} onToggle={onToggleDone} />
          </span>
        </div>
      )}
      <article
        aria-label={name}
        className={`grid grid-cols-[52px_minmax(0,1fr)] gap-2.5 px-1 py-4 lg:row-span-5 lg:grid-cols-1 lg:grid-rows-subgrid lg:gap-0 lg:min-w-0 lg:border-l lg:px-3 ${
          done ? "hidden lg:grid lg:opacity-55" : ""
        } ${
          isToday
            ? "my-2 rounded-[18px] border border-[#ebd9c7] bg-surface px-3 shadow-[0_2px_10px_rgba(71,14,2,0.05)] lg:my-0 lg:rounded-none lg:border-y-0 lg:border-r-0 lg:shadow-none"
            : "border-t border-line lg:border-t-0"
        }`}
      >
        <div className="flex flex-col items-start gap-0.5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <span className={`block text-xs font-semibold tracking-[0.08em] ${isToday ? "text-ember" : "text-subtle"}`}>
              {shortName}
            </span>
            <span className={`block font-serif text-[32px] font-medium leading-none lg:text-[28px] ${isToday ? "text-ember" : ""}`}>
              {dayNumber}
            </span>
            {isToday && (
              <span className="mt-1.5 inline-block rounded-full bg-ember px-2 py-0.5 text-[11px] font-semibold text-cream">
                {t.planner.today}
              </span>
            )}
          </div>
          <span className="hidden lg:block">
            {canToggleDone && <DoneToggle done={done} disabled={disabled} onToggle={onToggleDone} />}
          </span>
        </div>

        <div className="min-w-0 lg:contents">
          <div className="flex h-6 items-center justify-between lg:mb-1 lg:mt-1">
            <span className="whitespace-nowrap text-[13px] text-subtle">
              {day.priced > 0 && t.planner.dayCost(formatEuro(day.total, t.meta.intlLocale))}
            </span>
            <span className="flex items-center">
              {!done && (
                <button
                  type="button"
                  onClick={onRandomize}
                  disabled={disabled}
                  title={t.planner.randomizeDay}
                  aria-label={t.planner.randomizeDay}
                  className="-my-2 flex h-11 w-11 items-center justify-center rounded-full text-faint hover:text-ember disabled:opacity-40 lg:h-9 lg:w-9"
                >
                  <Dices className="h-[18px] w-[18px]" strokeWidth={1.75} />
                </button>
              )}
              <span className="lg:hidden">
                {canToggleDone && <DoneToggle done={done} disabled={disabled} onToggle={onToggleDone} />}
              </span>
            </span>
          </div>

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
      </article>
    </>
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
      className={`-mx-1.5 grid grid-cols-[74px_minmax(0,1fr)] items-baseline gap-2 rounded-xl px-1.5 py-1.5 transition lg:block lg:min-h-[92px] lg:border-t lg:border-line lg:py-2.5 ${
        isOver ? "bg-chef-50 ring-2 ring-chef-200" : ""
      }`}
    >
      <p className="text-[13px] text-subtle lg:mb-1 lg:text-xs lg:font-semibold">{t.planner.slots[slot]}</p>
      <div className="flex min-w-0 flex-col items-start gap-1">
        {entries.map((entry) => (
          <PlannedItem
            key={entry.id}
            entry={entry}
            title={titleOf(entry.recipeId)}
            locked={locked}
            onOpen={() => onOpen(entry.id)}
            onRemove={() => onRemove(entry.id)}
          />
        ))}
        {!locked &&
          (dragging ? (
            entries.length === 0 && (
              <span className="flex h-8 w-full items-center justify-center rounded-lg border border-dashed border-line-strong text-sm text-subtle">
                {t.planner.dropHere}
              </span>
            )
          ) : (
            <button
              type="button"
              onClick={onAdd}
              aria-label={t.planner.addMealTo(t.planner.slots[slot])}
              className={`flex h-8 items-center gap-1.5 text-[15px] font-medium text-ember hover:text-ember-dark ${
                entries.length > 0 ? "text-sm opacity-70 hover:opacity-100" : ""
              }`}
            >
              <Plus className="h-4 w-4" strokeWidth={2.25} />
              {entries.length === 0 && t.planner.addMeal}
            </button>
          ))}
        {locked && entries.length === 0 && <span className="text-sm text-faint">—</span>}
      </div>
    </div>
  );
}

type PlannedItemProps = {
  entry: PlannedEntry;
  title: string;
  locked: boolean;
  onOpen: () => void;
  onRemove: () => void;
};

function PlannedItem({ entry, title, locked, onOpen, onRemove }: PlannedItemProps) {
  const t = useT();
  const saving = entry.id.startsWith("temp-");
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `entry-${entry.id}`,
    data: { entry, title } satisfies DragData,
    disabled: saving || locked,
  });

  return (
    <div
      ref={setNodeRef}
      className={`group flex max-w-full items-baseline gap-1 ${isDragging ? "opacity-40" : ""} ${saving ? "opacity-60" : ""}`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={onOpen}
        disabled={saving}
        className={`min-w-0 touch-manipulation text-left font-serif text-lg font-medium leading-snug hover:text-ember lg:text-base ${
          locked ? "" : "cursor-grab active:cursor-grabbing"
        }`}
      >
        {title}
        {entry.isLeftover && (
          <span className="ml-2 inline-block rounded-md bg-cream-300 px-1.5 py-0.5 align-[2px] font-sans text-xs font-semibold text-subtle lg:ml-0 lg:mt-1 lg:block lg:w-fit">
            {t.planner.leftoversTag}
          </span>
        )}
      </button>
      {!locked && (
        <button
          type="button"
          onClick={onRemove}
          disabled={saving}
          aria-label={t.planner.removeFromDay}
          className="flex h-7 w-7 shrink-0 items-center justify-center self-center rounded-full text-faint opacity-60 hover:bg-cream-200 hover:text-danger hover:opacity-100 disabled:opacity-30 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
