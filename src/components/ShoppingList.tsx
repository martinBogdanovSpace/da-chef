"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Archive, Check, Plus, Share2, Trash2, X } from "lucide-react";
import {
  addPantryItem,
  deleteShoppingListItem,
  moveItemToPantry,
  removePantryItem,
  setItemSection,
  toggleShoppingListItem,
} from "@/app/(app)/shopping-list/actions";
import { useT } from "@/lib/i18n/client";
import { formatQuantity } from "@/lib/format";
import { shareOrCopy } from "@/lib/share";
import { STORE_SECTIONS, sectionOrder, type StoreSection } from "@/lib/storeSections";
import { Sheet } from "@/components/Sheet";
import { ListTotalsCard, PriceLine, StoreOffers } from "@/components/ItemPrices";
import type { ItemPrice } from "@/lib/prices/pricing";

export type ShoppingItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  section: string;
  checked: boolean;
};

type Props = {
  items: ShoppingItem[];
  pantry: { id: string; name: string }[];
  rangeLabel: string;
  prices: Record<string, ItemPrice>;
  priceDateLabel: string | null;
};

type Change = { type: "toggle"; id: string; checked: boolean } | { type: "remove"; id: string };

export function ShoppingList({ items, pantry, rangeLabel, prices, priceDateLabel }: Props) {
  const t = useT();
  const locale = t.meta.intlLocale;
  const [, startTransition] = useTransition();
  // Local changes show at once; the next server refresh (ours or the periodic one) replaces them.
  const [optimisticItems, applyChange] = useOptimistic(items, (current: ShoppingItem[], change: Change) =>
    change.type === "toggle"
      ? current.map((i) => (i.id === change.id ? { ...i, checked: change.checked } : i))
      : current.filter((i) => i.id !== change.id)
  );
  const [openItemId, setOpenItemId] = useState<string | null>(null);
  const [pantryOpen, setPantryOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const openItem = optimisticItems.find((i) => i.id === openItemId) ?? null;

  const label = (item: ShoppingItem) =>
    item.quantity > 0 ? `${formatQuantity(item.quantity, locale)} ${item.unit}`.trim() : "";

  const sectionName = (section: string) => t.shopping.sections[section as StoreSection] ?? t.shopping.sections.other;

  const toBuy = optimisticItems.filter((i) => !i.checked);
  const groups = [...new Set(toBuy.map((i) => i.section))]
    .sort((a, b) => sectionOrder(a) - sectionOrder(b))
    .map((section) => ({
      section,
      items: toBuy.filter((i) => i.section === section).sort((a, b) => a.name.localeCompare(b.name, locale)),
    }));
  const inCart = optimisticItems.filter((i) => i.checked);

  function toggle(item: ShoppingItem) {
    startTransition(async () => {
      applyChange({ type: "toggle", id: item.id, checked: !item.checked });
      await toggleShoppingListItem(item.id, !item.checked);
    });
  }

  function remove(id: string, action: (id: string) => Promise<void>) {
    setOpenItemId(null);
    startTransition(async () => {
      applyChange({ type: "remove", id });
      await action(id);
    });
  }

  async function share() {
    const lines = [t.shopping.shareTitle(rangeLabel)];
    for (const group of groups) {
      lines.push("", sectionName(group.section));
      for (const item of group.items) lines.push(`• ${[label(item), item.name].filter(Boolean).join(" ")}`);
    }
    const result = await shareOrCopy(lines.join("\n"));
    if (result === "copied") {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={share}
          disabled={toBuy.length === 0}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface py-2 text-sm font-semibold text-ink-soft hover:bg-cream disabled:opacity-50"
        >
          {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
          {copied ? t.shopping.copied : t.shopping.share}
        </button>
        <button
          type="button"
          onClick={() => setPantryOpen(true)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface py-2 text-sm font-semibold text-ink-soft hover:bg-cream"
        >
          <Archive className="h-4 w-4" />
          {t.shopping.pantry}
          {pantry.length > 0 && <span className="text-subtle">({pantry.length})</span>}
        </button>
      </div>

      <ListTotalsCard prices={toBuy.map((item) => prices[item.id])} />

      {optimisticItems.length === 0 ? (
        <p className="mt-10 text-center text-sm text-muted">{t.shopping.empty}</p>
      ) : (
        <div className="mt-5 space-y-5 pb-4">
          {groups.map((group) => (
            <section key={group.section}>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-forest">
                {sectionName(group.section)}
              </h2>
              <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
                {group.items.map((item) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    price={prices[item.id]}
                    quantityLabel={label(item)}
                    onToggle={() => toggle(item)}
                    onOpen={() => setOpenItemId(item.id)}
                  />
                ))}
              </ul>
            </section>
          ))}
          {inCart.length > 0 && (
            <section>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-subtle">{t.shopping.inCart}</h2>
              <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-cream-200/60">
                {inCart.map((item) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    quantityLabel={label(item)}
                    onToggle={() => toggle(item)}
                    onOpen={() => setOpenItemId(item.id)}
                  />
                ))}
              </ul>
            </section>
          )}
          {priceDateLabel && <p className="text-xs text-faint">{t.shopping.prices.source(priceDateLabel)}</p>}
        </div>
      )}

      {openItem && (
        <Sheet
          title={openItem.name}
          subtitle={label(openItem) || undefined}
          onClose={() => setOpenItemId(null)}
        >
          <StoreOffers itemName={openItem.name} price={prices[openItem.id]} />
          <p className="text-xs font-semibold uppercase tracking-wide text-subtle">{t.shopping.section}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {STORE_SECTIONS.map((section) => {
              const active = openItem.section === section;
              return (
                <button
                  key={section}
                  type="button"
                  onClick={() => {
                    setOpenItemId(null);
                    if (!active) startTransition(() => setItemSection(openItem.id, section));
                  }}
                  className={`rounded-xl border px-3 py-2 text-left text-sm font-medium ${
                    active
                      ? "border-forest bg-forest text-cream"
                      : "border-line bg-surface text-ink-soft hover:bg-cream"
                  }`}
                >
                  {t.shopping.sections[section]}
                </button>
              );
            })}
          </div>
          <div className="mt-5 space-y-2">
            <button
              type="button"
              onClick={() => remove(openItem.id, moveItemToPantry)}
              className="flex w-full items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-left hover:bg-cream"
            >
              <Archive className="mt-0.5 h-5 w-5 shrink-0 text-forest" />
              <span>
                <span className="block text-[15px] font-medium text-ink-soft">{t.shopping.moveToPantry}</span>
                <span className="block text-xs text-subtle">{t.shopping.moveToPantryHint}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => remove(openItem.id, deleteShoppingListItem)}
              className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-left text-[15px] font-medium text-terracotta-dark hover:bg-cream"
            >
              <Trash2 className="h-5 w-5" />
              {t.shopping.removeItem}
            </button>
          </div>
        </Sheet>
      )}

      {pantryOpen && <PantrySheet pantry={pantry} onClose={() => setPantryOpen(false)} />}
    </>
  );
}

type ItemRowProps = {
  item: ShoppingItem;
  price?: ItemPrice;
  quantityLabel: string;
  onToggle: () => void;
  onOpen: () => void;
};

function ItemRow({ item, price, quantityLabel, onToggle, onOpen }: ItemRowProps) {
  return (
    <li className="flex items-center gap-3 px-4">
      <input
        type="checkbox"
        checked={item.checked}
        onChange={onToggle}
        aria-label={item.name}
        className="h-5 w-5 shrink-0 cursor-pointer rounded accent-forest"
      />
      <button
        type="button"
        onClick={onOpen}
        className={`flex min-w-0 flex-1 items-baseline gap-2 py-3 text-left text-[15px] ${
          item.checked ? "text-subtle line-through" : "text-ink"
        }`}
      >
        <span className="min-w-0 flex-1">
          {item.name}
          {!item.checked && <PriceLine price={price} />}
        </span>
        {quantityLabel && (
          <span
            className={`shrink-0 text-sm font-medium tabular-nums ${item.checked ? "" : "text-terracotta-dark"}`}
          >
            {quantityLabel}
          </span>
        )}
      </button>
    </li>
  );
}

function PantrySheet({ pantry, onClose }: { pantry: { id: string; name: string }[]; onClose: () => void }) {
  const t = useT();
  const [name, setName] = useState("");
  const [isPending, startTransition] = useTransition();

  return (
    <Sheet title={t.shopping.pantry} subtitle={t.shopping.pantryHint} onClose={onClose}>
      {pantry.length === 0 ? (
        <p className="text-sm text-muted">{t.shopping.pantryEmpty}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {pantry.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-0.5 rounded-full bg-forest-50 py-1.5 pl-3 pr-1.5 text-sm font-medium text-forest"
            >
              {item.name}
              <button
                type="button"
                disabled={isPending}
                onClick={() => startTransition(() => removePantryItem(item.id))}
                aria-label={t.shopping.removeFromPantry(item.name)}
                className="rounded-full p-0.5 hover:bg-forest-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          startTransition(async () => {
            await addPantryItem(name);
            setName("");
          });
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t.shopping.pantryPlaceholder}
          aria-label={t.shopping.pantry}
          className="min-w-0 flex-1 rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-base text-ink placeholder:text-faint focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
        />
        <button
          type="submit"
          disabled={isPending || !name.trim()}
          aria-label={t.common.add}
          className="flex items-center justify-center rounded-xl bg-forest px-3.5 text-cream hover:bg-forest-dark disabled:opacity-50"
        >
          <Plus className="h-5 w-5" />
        </button>
      </form>
    </Sheet>
  );
}
