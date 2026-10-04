"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";

type Props = {
  id: string;
  index: number;
  value: string;
  onChange: (value: string) => void;
  onRemove: () => void;
};

export function SortableStepRow({ id, index, value, onChange, onRemove }: Props) {
  const t = useT();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex gap-2 rounded-xl ${isDragging ? "z-10 bg-terracotta-50 ring-2 ring-terracotta-200" : ""}`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="flex w-7 shrink-0 cursor-grab touch-none items-center justify-center text-faint active:cursor-grabbing"
        aria-label={t.form.dragStep}
      >
        <GripVertical className="h-5 w-5" />
      </button>
      <span className="pt-3 text-sm font-semibold text-faint">{index + 1}.</span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        className="flex-1 rounded-xl border border-line-strong bg-surface px-3 py-2 text-base text-ink placeholder:text-faint focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
        placeholder={t.form.stepPlaceholder}
      />
      <button
        type="button"
        onClick={onRemove}
        className="px-1 text-faint hover:text-muted"
        aria-label={t.form.removeStep}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
