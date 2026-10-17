"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Archive, Check, ChevronDown, Plus, Share2, ShoppingCart, Trash2, X } from "lucide-react";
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
  // Server-rendered pieces placed inside the list: the generate button, notes, the add form, clearing.
  actions?: React.ReactNode;
  notes?: React.ReactNode;
  addForm?: React.ReactNode;
  footer?: React.ReactNode;
};

type Change = { type: "toggle"; id: string; checked: boolean } | { type: "remove"; id: string };

export function ShoppingList({
  items,
  pantry,
  rangeLabel,
  prices,
  priceDateLabel,
  actions,
  notes,
  addForm,
  footer,
}: Props) {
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
  const [cartOpen, setCartOpen] = useState(false);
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

  const total = optimisticItems.length;
  const progress = total > 0 ? Math.round((inCart.length / total) * 100) : 0;

  return (
    <>
      {total > 0 && (
        <>
          <p aria-live="polite" className="mt-3 flex justify-between text-sm text-subtle">
            <span>
              <strong className="font-semibold text-ink">{t.shopping.remainingShort(toBuy.length, total)}</strong>{" "}
              {t.shopping.left}
            </span>
          </p>
          <div
            role="progressbar"
            aria-label={t.shopping.inCart}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={inCart.length}
            className="mt-2 h-2 overflow-hidden rounded-full bg-line"
          >
            <div className="h-full rounded-full bg-chef transition-[width]" style={{ width: `${progress}%` }} />
          </div>
        </>
      )}

      <ListTotalsCard prices={toBuy.map((item) => prices[item.id])} priceDateLabel={priceDateLabel} />

      <div className="-mx-5 mt-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] md:mx-0 md:px-0">
        {actions}
        <button type="button" onClick={() => setPantryOpen(true)} className={pillClass}>
          <Archive className="h-4 w-4" strokeWidth={1.75} />
          {t.shopping.pantry}
          {pantry.length > 0 && <span className="text-subtle">{pantry.length}</span>}
        </button>
        <button type="button" onClick={share} disabled={toBuy.length === 0} className={pillClass}>
          {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" strokeWidth={1.75} />}
          {copied ? t.shopping.copied : t.shopping.share}
        </button>
      </div>
      {notes}

      <div className="mt-5">{addForm}</div>

      {total === 0 ? (
        <div className="flex flex-col items-center py-14 text-center">
          <span className="flex h-[120px] w-[120px] items-center justify-center rounded-full bg-[#f3e6d3] text-ember shadow-[inset_0_0_0_10px_#fffbf5,inset_0_0_0_11px_#e3d5c6]">
            <ShoppingCart className="h-10 w-10" strokeWidth={1.75} />
          </span>
          <h2 className="mt-6 font-serif text-[26px] font-medium">{t.shopping.emptyTitle}</h2>
          <p className="mt-2.5 max-w-xs text-[15px] leading-relaxed text-subtle">{t.shopping.empty}</p>
        </div>
      ) : (
        <div className="pb-4">
          {groups.map((group) => (
            <section key={group.section} className="mt-6">
              <h2 className="flex items-baseline gap-2 font-serif text-xl font-medium">
                {sectionName(group.section)}
                <span className="font-sans text-[13px] font-medium text-subtle">{group.items.length}</span>
              </h2>
              <ul className="mt-1">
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
            <section className="mt-6 rounded-2xl bg-cream-200">
              <button
                type="button"
                aria-expanded={cartOpen}
                onClick={() => setCartOpen((open) => !open)}
                className="flex h-14 w-full items-center justify-between px-4 text-[15px] font-semibold text-ink-soft"
              >
                <span className="flex items-center gap-2.5">
                  <span className="flex h-[26px] w-[26px] items-center justify-center rounded-lg bg-ember text-cream">
                    <Check className="h-[15px] w-[15px]" strokeWidth={2.75} />
                  </span>
                  {t.shopping.inCart} · {inCart.length}
                </span>
                <ChevronDown className={`h-5 w-5 text-subtle transition ${cartOpen ? "rotate-180" : ""}`} />
              </button>
              {cartOpen && (
                <ul className="px-4 pb-2">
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
              )}
            </section>
          )}
          {footer}
        </div>
      )}

      {openItem && (
        <Sheet
          title={openItem.name}
          subtitle={label(openItem) || undefined}
          onClose={() => setOpenItemId(null)}
        >
          <StoreOffers itemName={openItem.name} price={prices[openItem.id]} />
          <p className="text-[13px] font-semibold text-subtle">{t.shopping.section}</p>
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
                  className={`min-h-11 rounded-xl border px-3 py-2 text-left text-sm font-medium ${
                    active
                      ? "border-ember bg-ember-50 text-ember"
                      : "border-line bg-surface text-ink-soft hover:bg-cream-200"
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
              className="flex w-full items-start gap-3 rounded-[14px] border border-line bg-surface px-4 py-3 text-left hover:bg-cream-200"
            >
              <Archive className="mt-0.5 h-5 w-5 shrink-0 text-ember" />
              <span>
                <span className="block text-[15px] font-medium text-ink-soft">{t.shopping.moveToPantry}</span>
                <span className="block text-sm text-subtle">{t.shopping.moveToPantryHint}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => remove(openItem.id, deleteShoppingListItem)}
              className="flex min-h-[52px] w-full items-center gap-3 rounded-[14px] border border-line bg-surface px-4 text-left text-[15px] font-medium text-danger hover:bg-cream-200"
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

const pillClass =
  "flex h-10 shrink-0 items-center gap-2 rounded-full border border-line-strong px-3.5 text-sm font-medium hover:bg-cream-200 disabled:opacity-50";

type ItemRowProps = {
  item: ShoppingItem;
  price?: ItemPrice;
  quantityLabel: string;
  onToggle: () => void;
  onOpen: () => void;
};

// A square tick box (the whole left edge is the target) and the item, which opens its details.
function ItemRow({ item, price, quantityLabel, onToggle, onOpen }: ItemRowProps) {
  return (
    <li className="flex min-h-[54px] items-center border-t border-line first:border-t-0">
      <label className="flex h-[54px] w-11 shrink-0 cursor-pointer items-center">
        <input type="checkbox" checked={item.checked} onChange={onToggle} aria-label={item.name} className="peer sr-only" />
        <span
          aria-hidden="true"
          className="flex h-[26px] w-[26px] items-center justify-center rounded-lg border-2 border-[#b8a898] text-cream peer-checked:border-ember peer-checked:bg-ember peer-focus-visible:ring-2 peer-focus-visible:ring-ember/40"
        >
          {item.checked && <Check className="h-[15px] w-[15px]" strokeWidth={2.75} />}
        </span>
      </label>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className={`block text-[17px] ${item.checked ? "text-subtle line-through decoration-faint" : ""}`}>
            {item.name}
          </span>
          {!item.checked && <PriceLine price={price} />}
        </span>
        {quantityLabel && (
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums ${
              item.checked ? "text-subtle" : "bg-[#f2e3ce]"
            }`}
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
              className="flex items-center gap-0.5 rounded-full bg-cream-200 py-1 pl-3.5 pr-1 text-[15px]"
            >
              {item.name}
              <button
                type="button"
                disabled={isPending}
                onClick={() => startTransition(() => removePantryItem(item.id))}
                aria-label={t.shopping.removeFromPantry(item.name)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-subtle hover:bg-cream-300 hover:text-danger"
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
          className="h-12 min-w-0 flex-1 rounded-[14px] border border-line-strong bg-surface px-4 text-base text-ink placeholder:text-faint focus:border-ember focus:outline-none focus:ring-2 focus:ring-ember/15"
        />
        <button
          type="submit"
          disabled={isPending || !name.trim()}
          aria-label={t.common.add}
          className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-ember text-cream hover:bg-ember-dark disabled:opacity-50"
        >
          <Plus className="h-5 w-5" />
        </button>
      </form>
    </Sheet>
  );
}
