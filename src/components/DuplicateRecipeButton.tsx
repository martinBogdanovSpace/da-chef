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
      className="flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-cream-200 disabled:opacity-60"
    >
      <Copy className="h-5 w-5" strokeWidth={1.75} />
    </button>
  );
}
