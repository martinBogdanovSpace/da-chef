"use client";

import { useTransition } from "react";
import { Copy } from "lucide-react";
import { duplicateRecipe } from "@/app/(app)/recipes/actions";
import { useT } from "@/lib/i18n/client";

export function DuplicateRecipeButton({ id }: { id: string }) {
  const t = useT();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(() => duplicateRecipe(id))}
      aria-label={t.recipes.duplicate}
      title={t.recipes.duplicate}
      className="flex items-center justify-center rounded-full border border-line-strong bg-surface p-2 text-ink-soft hover:bg-cream-200 disabled:opacity-60"
    >
      <Copy className="h-4 w-4" />
    </button>
  );
}
