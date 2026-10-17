"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { addShoppingListItem } from "@/app/(app)/shopping-list/actions";
import { useT } from "@/lib/i18n/client";

const inputClass =
  "h-12 rounded-[14px] border border-line-strong bg-surface text-base text-ink placeholder:text-faint focus:border-ember focus:outline-none focus:ring-2 focus:ring-ember/15";

export function AddShoppingItemForm({ weekStartIso }: { weekStartIso: string }) {
  const t = useT();
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    startTransition(() => addShoppingListItem(weekStartIso, name, quantity, unit));
    setName("");
    setQuantity(1);
    setUnit("");
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <input
        value={quantity}
        onChange={(e) => setQuantity(Number(e.target.value) || 0)}
        type="number"
        min={0}
        step="any"
        aria-label={t.shopping.quantity}
        className={`w-16 px-2.5 text-right ${inputClass}`}
      />
      <input
        value={unit}
        onChange={(e) => setUnit(e.target.value)}
        placeholder={t.shopping.unitPlaceholder}
        aria-label={t.shopping.unit}
        className={`w-[72px] px-2.5 ${inputClass}`}
      />
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={t.shopping.addItemPlaceholder}
        aria-label={t.shopping.itemName}
        className={`min-w-0 flex-1 px-4 ${inputClass}`}
      />
      <button
        type="submit"
        disabled={isPending}
        aria-label={t.shopping.addItem}
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-ember text-cream hover:bg-ember-dark disabled:opacity-60"
      >
        <Plus className="h-5 w-5" />
      </button>
    </form>
  );
}
