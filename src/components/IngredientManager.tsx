"use client";

import { useState, useTransition } from "react";
import { ArrowRight, Check, Pencil, Sparkles, X } from "lucide-react";
import { findDuplicates, mergeIngredients, removeAlias } from "@/app/(app)/profile/ingredients/actions";
import type { DuplicateSuggestion } from "@/lib/ingredients/aliases";
import { useT } from "@/lib/i18n/client";

export type IngredientRow = { name: string; recipeCount: number; aliases: string[] };

const fieldClass =
  "min-w-0 flex-1 rounded-xl border border-line-strong bg-surface px-3 py-2 text-base text-ink placeholder:text-faint focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15";

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

// The rows come from the server and refresh after each change; only suggestions live here.
export function IngredientManager({ ingredients }: { ingredients: IngredientRow[] }) {
  const t = useT();
  const [suggestions, setSuggestions] = useState<DuplicateSuggestion[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [finding, setFinding] = useState(false);

  function run(action: () => Promise<void>) {
    setError(null);
    startTransition(async () => {
      try {
        await action();
      } catch {
        setError(t.common.somethingWrong);
      }
    });
  }

  async function handleFind() {
    setError(null);
    setFinding(true);
    try {
      const result = await findDuplicates();
      if ("suggestions" in result) setSuggestions(result.suggestions);
      else
        setError(
          result.error === "notConfigured"
            ? t.ingredients.aiNotConfigured
            : result.error === "rateLimited"
              ? t.nutrition.errors.rateLimited
              : t.ingredients.failed
        );
    } catch {
      setError(t.ingredients.failed);
    } finally {
      setFinding(false);
    }
  }

  function dropSuggestion(suggestion: DuplicateSuggestion) {
    setSuggestions((list) => list?.filter((s) => s !== suggestion) ?? null);
  }

  function handleRename(row: IngredientRow, to: string) {
    const target = to.trim();
    if (!target || target === row.name) {
      setEditing(null);
      return;
    }
    const existing = ingredients.find((i) => i !== row && sameName(i.name, target));
    if (existing && !confirm(t.ingredients.confirmMerge(row.name, existing.name))) return;
    run(async () => {
      await mergeIngredients([row.name], existing?.name ?? target);
      setEditing(null);
    });
  }

  return (
    <div className="mt-5 pb-6">
      <button
        type="button"
        onClick={handleFind}
        disabled={finding || isPending || ingredients.length === 0}
        className="flex items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-cream hover:bg-forest-dark disabled:opacity-50"
      >
        <Sparkles className="h-4 w-4" />
        {finding ? t.ingredients.finding : t.ingredients.findDuplicates}
      </button>

      {error && <p className="mt-2 text-sm font-medium text-terracotta-dark">{error}</p>}

      {suggestions && (
        <section className="mt-4">
          <h2 className="text-sm font-semibold text-ink-soft">{t.ingredients.suggestionsTitle}</h2>
          {suggestions.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{t.ingredients.noDuplicates}</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {suggestions.map((s) => (
                <li key={`${s.name}|${s.members.join("|")}`} className="rounded-2xl border border-line bg-surface p-3">
                  <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[15px] text-ink">
                    <span className="text-ink-soft">{s.members.join(" · ")}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-subtle" />
                    <span className="font-semibold">{s.name}</span>
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        run(async () => {
                          await mergeIngredients(s.members, s.name);
                          dropSuggestion(s);
                        })
                      }
                      className="rounded-full bg-forest px-3 py-1.5 text-sm font-semibold text-cream hover:bg-forest-dark disabled:opacity-50"
                    >
                      {s.members.length > 1 ? t.ingredients.mergeAs(s.name) : t.ingredients.renameTo(s.name)}
                    </button>
                    <button
                      type="button"
                      onClick={() => dropSuggestion(s)}
                      className="rounded-full border border-line-strong px-3 py-1.5 text-sm font-medium text-ink-soft hover:bg-cream-200"
                    >
                      {t.ingredients.skip}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {ingredients.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">
          {t.ingredients.empty}
        </p>
      ) : (
        <ul className="mt-5 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {ingredients.map((row) => (
            <IngredientItem
              key={row.name}
              row={row}
              editing={editing === row.name}
              disabled={isPending}
              onEdit={() => {
                setError(null);
                setEditing(row.name);
              }}
              onCancel={() => setEditing(null)}
              onRename={(to) => handleRename(row, to)}
              onRemoveAlias={(alias) => run(() => removeAlias(alias))}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

type ItemProps = {
  row: IngredientRow;
  editing: boolean;
  disabled: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onRename: (to: string) => void;
  onRemoveAlias: (alias: string) => void;
};

function IngredientItem({ row, editing, disabled, onEdit, onCancel, onRename, onRemoveAlias }: ItemProps) {
  const t = useT();
  const [draft, setDraft] = useState(row.name);

  if (editing) {
    return (
      <li className="px-3 py-2">
        <form
          className="flex items-center gap-1"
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
              if (e.key === "Escape") onCancel();
            }}
            maxLength={80}
            aria-label={t.ingredients.rename}
            className={fieldClass}
          />
          <button
            type="submit"
            disabled={disabled}
            aria-label={t.ingredients.save}
            className="rounded-full p-2 text-forest hover:bg-forest-50 disabled:opacity-50"
          >
            <Check className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onCancel}
            aria-label={t.common.cancel}
            className="rounded-full p-2 text-subtle hover:bg-cream-200"
          >
            <X className="h-5 w-5" />
          </button>
        </form>
      </li>
    );
  }

  return (
    <li className="flex items-start gap-2 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium text-ink">{row.name}</p>
        <p className="text-xs text-subtle">{t.ingredients.recipeCount(row.recipeCount)}</p>
        {row.aliases.length > 0 && (
          <p className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted">
            {t.ingredients.alsoCalled}
            {row.aliases.map((alias) => (
              <span key={alias} className="flex items-center gap-0.5 rounded-full bg-cream-200 py-0.5 pl-2 pr-1">
                {alias}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onRemoveAlias(alias)}
                  aria-label={t.ingredients.removeAlias(alias)}
                  title={t.ingredients.removeAlias(alias)}
                  className="rounded-full p-0.5 text-subtle hover:text-ink disabled:opacity-50"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => {
          setDraft(row.name);
          onEdit();
        }}
        aria-label={t.ingredients.rename}
        title={t.ingredients.rename}
        className="rounded-full p-2 text-ink-soft hover:bg-cream-200"
      >
        <Pencil className="h-4 w-4" />
      </button>
    </li>
  );
}
