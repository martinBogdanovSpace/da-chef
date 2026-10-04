"use client";

import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { toggleShoppingListItem, deleteShoppingListItem } from "@/app/(app)/shopping-list/actions";
import { useT } from "@/lib/i18n/client";

type Props = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  checked: boolean;
};

export function ShoppingListItemRow({ id, name, quantity, unit, checked: initialChecked }: Props) {
  const t = useT();
  const [checked, setChecked] = useState(initialChecked);
  const [removed, setRemoved] = useState(false);
  const [, startTransition] = useTransition();

  if (removed) return null;

  return (
    <li
      className={`flex items-center gap-3 rounded-xl border px-4 py-3 transition ${
        checked ? "border-line bg-cream-200" : "border-line bg-surface shadow-sm"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => {
          const next = e.target.checked;
          setChecked(next);
          startTransition(() => toggleShoppingListItem(id, next));
        }}
        className="h-5 w-5 shrink-0 cursor-pointer rounded accent-forest"
      />
      <span className={`flex-1 text-sm ${checked ? "text-subtle line-through" : "text-ink-soft"}`}>
        {quantity > 0 && (
          <>
            <span className={`font-semibold ${checked ? "" : "text-ink"}`}>
              {quantity} {unit}
            </span>{" "}
          </>
        )}
        {name}
      </span>
      <button
        type="button"
        aria-label={t.shopping.removeItem}
        onClick={() => {
          setRemoved(true);
          startTransition(() => deleteShoppingListItem(id));
        }}
        className="rounded-md p-1 text-faint hover:bg-cream-200 hover:text-muted"
      >
        <X className="h-4 w-4" />
      </button>
    </li>
  );
}
