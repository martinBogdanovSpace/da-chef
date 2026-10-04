"use client";

import { useId, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import {
  DndContext,
  DragOverlay,
  type DragEndEvent,
  type DragStartEvent,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { Dices, GripVertical, Shuffle, X } from "lucide-react";
import {
  addRecipeToDay,
  randomizeDay,
  randomizeWeek,
  removeMealPlanEntry,
  type PlannedEntry,
} from "@/app/(app)/planner/actions";
import { useT } from "@/lib/i18n/client";
import { getWeekStart, weekStartParam } from "@/lib/week";

// Which day of the shown week is "today" in the viewer's own timezone, or null if it's another week.
function todayInWeek(weekStartIso: string): number | null {
  const now = new Date();
  const localToday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  if (weekStartParam(getWeekStart(localToday)) !== weekStartIso) return null;
  return (now.getDay() + 6) % 7;
}

const noopSubscribe = () => () => {};

type Recipe = { id: string; title: string };

type Props = {
  weekStartIso: string;
  days: { dayOfWeek: number; name: string; dateLabel: string }[];
  recipes: Recipe[];
  initialEntries: PlannedEntry[];
};

export function PlannerBoard({ weekStartIso, days, recipes, initialEntries }: Props) {
  const t = useT();
  const [entries, setEntries] = useState(initialEntries);
  const [activeRecipe, setActiveRecipe] = useState<Recipe | null>(null);
  const [isPending, startTransition] = useTransition();
  // Stable across server and client, so dnd-kit's generated aria ids hydrate cleanly.
  const dndId = useId();
  // Read from the browser's clock only; the server render has no "today" to avoid timezone mismatches.
  const today = useSyncExternalStore(
    noopSubscribe,
    () => todayInWeek(weekStartIso),
    () => null
  );

  const titleById = useMemo(() => new Map(recipes.map((r) => [r.id, r.title])), [recipes]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } })
  );

  function handleDragStart(event: DragStartEvent) {
    const recipe = event.active.data.current?.recipe as Recipe | undefined;
    setActiveRecipe(recipe ?? null);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveRecipe(null);
    const recipe = event.active.data.current?.recipe as Recipe | undefined;
    const dayOfWeek = event.over?.data.current?.dayOfWeek as number | undefined;
    if (!recipe || dayOfWeek === undefined) return;

    const tempId = `temp-${Date.now()}`;
    setEntries((current) => [...current, { id: tempId, dayOfWeek, recipeId: recipe.id }]);

    startTransition(async () => {
      try {
        const saved = await addRecipeToDay(weekStartIso, dayOfWeek, recipe.id);
        setEntries((current) => current.map((e) => (e.id === tempId ? saved : e)));
      } catch {
        setEntries((current) => current.filter((e) => e.id !== tempId));
      }
    });
  }

  function handleRemove(id: string) {
    setEntries((current) => current.filter((e) => e.id !== id));
    startTransition(() => removeMealPlanEntry(id));
  }

  function handleRandomizeDay(dayOfWeek: number) {
    startTransition(async () => {
      const entry = await randomizeDay(weekStartIso, dayOfWeek);
      if (!entry) return;
      setEntries((current) => [...current.filter((e) => e.dayOfWeek !== dayOfWeek), entry]);
    });
  }

  function handleRandomizeWeek() {
    if (entries.length > 0 && !confirm(t.planner.confirmRandomizeWeek)) return;
    startTransition(async () => {
      setEntries(await randomizeWeek(weekStartIso));
    });
  }

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveRecipe(null)}
    >
      <div className="sticky top-0 z-20 -mx-4 border-b border-line bg-cream/95 px-4 pb-3 pt-3 backdrop-blur">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-subtle">
            {t.planner.dragHint}
          </p>
          <button
            type="button"
            onClick={handleRandomizeWeek}
            disabled={isPending}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-terracotta hover:bg-terracotta-50 disabled:opacity-50"
          >
            <Shuffle className="h-3.5 w-3.5" />
            {t.planner.randomizeWeek}
          </button>
        </div>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {recipes.map((recipe) => (
            <DraggableRecipeChip key={recipe.id} recipe={recipe} />
          ))}
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {days.map((day) => (
          <DayDropZone
            key={day.dayOfWeek}
            dayOfWeek={day.dayOfWeek}
            name={day.name}
            dateLabel={day.dateLabel}
            isToday={today === day.dayOfWeek}
            entries={entries.filter((e) => e.dayOfWeek === day.dayOfWeek)}
            titleById={titleById}
            disabled={isPending}
            onRemove={handleRemove}
            onRandomize={() => handleRandomizeDay(day.dayOfWeek)}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={null}>
        {activeRecipe ? <ChipBody title={activeRecipe.title} floating /> : null}
      </DragOverlay>
    </DndContext>
  );
}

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
    data: { recipe },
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

type DayDropZoneProps = {
  dayOfWeek: number;
  name: string;
  dateLabel: string;
  isToday: boolean;
  entries: PlannedEntry[];
  titleById: Map<string, string>;
  disabled: boolean;
  onRemove: (id: string) => void;
  onRandomize: () => void;
};

function DayDropZone({
  dayOfWeek,
  name,
  dateLabel,
  isToday,
  entries,
  titleById,
  disabled,
  onRemove,
  onRandomize,
}: DayDropZoneProps) {
  const t = useT();
  const { setNodeRef, isOver } = useDroppable({ id: `day-${dayOfWeek}`, data: { dayOfWeek } });

  return (
    <div
      ref={setNodeRef}
      className={`rounded-2xl border bg-surface p-4 shadow-[0_1px_3px_rgba(60,45,25,0.06)] transition ${
        isOver
          ? "border-terracotta ring-2 ring-terracotta-200"
          : isToday
            ? "border-forest ring-1 ring-forest"
            : "border-line"
      }`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-baseline gap-2">
          <p className="font-serif text-lg font-semibold text-ink">{name}</p>
          <p className="text-xs font-medium text-subtle">{dateLabel}</p>
          {isToday && (
            <span className="self-center rounded-full bg-forest px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-cream">
              {t.planner.today}
            </span>
          )}
        </div>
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
      </div>

      {entries.length === 0 ? (
        <div
          className={`mt-3 rounded-xl border-2 border-dashed py-3 text-center text-sm ${
            isOver ? "border-terracotta-300 bg-terracotta-50 text-terracotta-dark" : "border-line text-subtle"
          }`}
        >
          {t.planner.dropHere}
        </div>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-2">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex items-center gap-1 rounded-full bg-terracotta-50 py-1.5 pl-3.5 pr-1.5 text-sm font-medium text-terracotta-dark ring-1 ring-terracotta-200"
            >
              {titleById.get(entry.recipeId) ?? t.planner.recipeFallback}
              <button
                type="button"
                onClick={() => onRemove(entry.id)}
                disabled={entry.id.startsWith("temp-")}
                aria-label={t.planner.removeFromDay}
                className="rounded-full p-0.5 text-terracotta-dark hover:bg-terracotta-100 disabled:opacity-40"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
