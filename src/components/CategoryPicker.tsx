"use client";

import { useState, useTransition } from "react";
import { Check, Plus } from "lucide-react";
import { createCategory } from "@/app/(app)/profile/categories/actions";
import { useT } from "@/lib/i18n/client";
import type { CategoryOption } from "@/lib/categories";

type Props = {
  categories: CategoryOption[];
  value: string[];
  onChange: (ids: string[]) => void;
  // Lets the form know about a category created here, so it stays in the list.
  onCreated: (category: CategoryOption) => void;
};

export function CategoryPicker({ categories, value, onChange, onCreated }: Props) {
  const t = useT();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle(id: string) {
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  }

  function create() {
    if (!name.trim()) {
      setAdding(false);
      return;
    }
    startTransition(async () => {
      const result = await createCategory(name);
      if ("error" in result) {
        setError(result.error === "duplicate" ? t.categories.duplicate : null);
        return;
      }
      onCreated(result.category);
      onChange([...value, result.category.id]);
      setName("");
      setError(null);
      setAdding(false);
    });
  }

  return (
    <div>
      <p className="block text-[13px] font-semibold text-ink-soft">{t.form.categories}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {categories.map((category) => {
          const selected = value.includes(category.id);
          return (
            <button
              key={category.id}
              type="button"
              onClick={() => toggle(category.id)}
              aria-pressed={selected}
              className={`flex h-10 items-center gap-1.5 rounded-full border-[1.5px] px-3.5 text-sm font-medium transition ${
                selected
                  ? "border-chef-200 bg-ember-50 text-ember"
                  : "border-line bg-surface text-ink-soft hover:bg-cream-200"
              }`}
            >
              {selected && <Check className="h-3.5 w-3.5" />}
              {category.name}
            </button>
          );
        })}
        {adding ? (
          <input
            autoFocus
            value={name}
            disabled={pending}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                create();
              } else if (e.key === "Escape") {
                setAdding(false);
                setName("");
              }
            }}
            onBlur={create}
            maxLength={40}
            enterKeyHint="done"
            placeholder={t.categories.namePlaceholder}
            aria-label={t.categories.newCategory}
            className="h-10 w-44 rounded-full border-[1.5px] border-ember bg-surface px-3.5 text-base text-ink placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-ember/15 sm:text-sm"
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex h-10 items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-line-strong px-3.5 text-sm font-medium text-ember hover:border-ember"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.categories.newCategory}
          </button>
        )}
      </div>
      {error && <p className="mt-1.5 text-[13px] font-medium text-danger">{error}</p>}
    </div>
  );
}
