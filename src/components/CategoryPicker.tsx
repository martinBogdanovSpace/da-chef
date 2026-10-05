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
      <p className="block text-sm font-medium text-ink-soft">{t.form.categories}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {categories.map((category) => {
          const selected = value.includes(category.id);
          return (
            <button
              key={category.id}
              type="button"
              onClick={() => toggle(category.id)}
              aria-pressed={selected}
              className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                selected
                  ? "border-forest bg-forest text-cream"
                  : "border-line-strong bg-surface text-ink-soft hover:bg-cream-200"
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
            className="w-44 rounded-full border border-forest bg-surface px-3 py-1.5 text-base text-ink placeholder:text-faint focus:outline-none focus:ring-2 focus:ring-forest/15 sm:text-sm"
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex items-center gap-1 rounded-full border border-dashed border-line-strong px-3 py-1.5 text-sm font-medium text-muted hover:border-forest hover:text-forest"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.categories.newCategory}
          </button>
        )}
      </div>
      {error && <p className="mt-1.5 text-xs font-medium text-terracotta-dark">{error}</p>}
    </div>
  );
}
