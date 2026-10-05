"use client";

import { useId, useState, useTransition } from "react";
import {
  DndContext,
  type DragEndEvent,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, GripVertical, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  createCategory,
  deleteCategory,
  renameCategory,
  reorderCategories,
  type CategoryResult,
} from "@/app/(app)/profile/categories/actions";
import { useT } from "@/lib/i18n/client";

type Item = { id: string; name: string; isBreakfast: boolean; recipeCount: number };

const fieldClass =
  "min-w-0 flex-1 rounded-xl border border-line-strong bg-surface px-3 py-2 text-base text-ink placeholder:text-faint focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15";

export function CategoryManager({ initialCategories }: { initialCategories: Item[] }) {
  const t = useT();
  const dndId = useId();
  const [items, setItems] = useState(initialCategories);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } })
  );

  function errorText(result: CategoryResult) {
    return "error" in result && result.error === "duplicate" ? t.categories.duplicate : null;
  }

  // Runs a server action; on failure restores the previous list.
  function run(action: () => Promise<void>, previous = items) {
    setError(null);
    startTransition(async () => {
      try {
        await action();
      } catch {
        setItems(previous);
        setError(t.common.somethingWrong);
      }
    });
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const previous = items;
    const next = arrayMove(
      items,
      items.findIndex((c) => c.id === active.id),
      items.findIndex((c) => c.id === over.id)
    );
    setItems(next);
    run(() => reorderCategories(next.map((c) => c.id)), previous);
  }

  function handleRename(id: string, name: string) {
    run(async () => {
      const result = await renameCategory(id, name);
      if ("category" in result) {
        setItems((current) => current.map((c) => (c.id === id ? { ...c, name: result.category.name } : c)));
        setEditingId(null);
      } else {
        setError(errorText(result));
      }
    });
  }

  function handleDelete(item: Item) {
    if (!confirm(t.categories.confirmDelete(item.name, item.recipeCount))) return;
    const previous = items;
    setItems(items.filter((c) => c.id !== item.id));
    run(() => deleteCategory(item.id), previous);
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    run(async () => {
      const result = await createCategory(newName);
      if ("category" in result) {
        setItems((current) => [...current, { ...result.category, recipeCount: 0 }]);
        setNewName("");
      } else {
        setError(errorText(result));
      }
    });
  }

  return (
    <div className="mt-5 pb-6">
      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">
          {t.categories.empty}
        </p>
      ) : (
        <DndContext id={dndId} sensors={sensors} onDragEnd={handleDragEnd}>
          <SortableContext items={items.map((c) => c.id)} strategy={verticalListSortingStrategy}>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {items.map((item) => (
                <CategoryRow
                  key={item.id}
                  item={item}
                  editing={editingId === item.id}
                  disabled={isPending}
                  onEdit={() => {
                    setError(null);
                    setEditingId(item.id);
                  }}
                  onCancel={() => setEditingId(null)}
                  onRename={(name) => handleRename(item.id, name)}
                  onDelete={() => handleDelete(item)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      {error && <p className="mt-2 text-sm font-medium text-terracotta-dark">{error}</p>}

      <form onSubmit={handleAdd} className="mt-4 flex gap-2">
        <input
          value={newName}
          onChange={(e) => {
            setNewName(e.target.value);
            setError(null);
          }}
          maxLength={40}
          placeholder={t.categories.namePlaceholder}
          aria-label={t.categories.newCategory}
          className={fieldClass}
        />
        <button
          type="submit"
          disabled={isPending || !newName.trim()}
          className="flex shrink-0 items-center gap-1.5 rounded-xl bg-forest px-4 text-sm font-semibold text-cream hover:bg-forest-dark disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {t.categories.add}
        </button>
      </form>
    </div>
  );
}

type RowProps = {
  item: Item;
  editing: boolean;
  disabled: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
};

function CategoryRow({ item, editing, disabled, onEdit, onCancel, onRename, onDelete }: RowProps) {
  const t = useT();
  const [draft, setDraft] = useState(item.name);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });

  function cancel() {
    setDraft(item.name);
    onCancel();
  }

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-2 bg-surface py-2 pl-1 pr-2 ${isDragging ? "relative z-10 shadow-lg" : ""}`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={t.categories.drag}
        className="flex h-9 w-8 shrink-0 cursor-grab touch-none items-center justify-center text-faint active:cursor-grabbing"
      >
        <GripVertical className="h-5 w-5" />
      </button>

      {editing ? (
        <form
          className="flex min-w-0 flex-1 items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            onRename(draft);
          }}
        >
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") cancel();
            }}
            maxLength={40}
            aria-label={t.categories.rename}
            className={fieldClass}
          />
          <button
            type="submit"
            disabled={disabled}
            aria-label={t.categories.save}
            className="rounded-full p-2 text-forest hover:bg-forest-50 disabled:opacity-50"
          >
            <Check className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={cancel}
            aria-label={t.common.cancel}
            className="rounded-full p-2 text-subtle hover:bg-cream-200"
          >
            <X className="h-5 w-5" />
          </button>
        </form>
      ) : (
        <>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-medium text-ink">{item.name}</p>
            <p className="text-xs text-subtle">
              {t.categories.recipeCount(item.recipeCount)}
              {item.isBreakfast && <span className="text-forest"> · {t.categories.breakfast}</span>}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDraft(item.name);
              onEdit();
            }}
            aria-label={t.categories.rename}
            title={t.categories.rename}
            className="rounded-full p-2 text-ink-soft hover:bg-cream-200"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={disabled}
            aria-label={t.categories.delete}
            title={t.categories.delete}
            className="rounded-full p-2 text-terracotta-dark hover:bg-terracotta-50 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </>
      )}
    </li>
  );
}
