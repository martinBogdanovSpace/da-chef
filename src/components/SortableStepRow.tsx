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
  invalid?: boolean;
};

export function SortableStepRow({ id, index, value, onChange, onRemove, invalid = false }: Props) {
  const t = useT();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`grid grid-cols-[28px_26px_minmax(0,1fr)_36px] items-start gap-1 rounded-xl ${isDragging ? "z-10 bg-chef-50 ring-2 ring-chef-200" : ""}`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="flex h-11 cursor-grab touch-none items-center justify-center text-faint active:cursor-grabbing"
        aria-label={t.form.dragStep}
      >
        <GripVertical className="h-5 w-5" />
      </button>
      <span aria-hidden="true" className="flex h-11 items-center font-serif text-[22px] text-chef">{index + 1}</span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        aria-label={t.form.stepLabel(index + 1)}
        aria-invalid={invalid}
        className={`min-h-[88px] w-full resize-none rounded-xl border bg-surface px-3 py-2.5 [field-sizing:content] text-[15px] leading-normal text-ink placeholder:text-faint focus:border-ember focus:outline-none focus:ring-2 focus:ring-ember/15 ${
          invalid ? "border-[1.5px] border-danger" : "border-line-strong"
        }`}
        placeholder={t.form.stepPlaceholder}
      />
      <button
        type="button"
        onClick={onRemove}
        className="flex h-11 w-9 items-center justify-center text-faint hover:text-danger"
        aria-label={t.form.removeStep}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
