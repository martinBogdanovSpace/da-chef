"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteRecipe } from "@/app/(app)/recipes/actions";
import { useT } from "@/lib/i18n/client";

export function DeleteRecipeButton({ id }: { id: string }) {
  const t = useT();
  const [pending, setPending] = useState(false);

  return (
    <button
      disabled={pending}
      onClick={() => {
        if (!confirm(t.recipes.confirmDelete)) return;
        setPending(true);
        deleteRecipe(id);
      }}
      aria-label={t.recipes.delete}
      title={pending ? t.recipes.deleting : t.recipes.delete}
      className="flex items-center justify-center rounded-full border border-line-strong bg-surface p-2 text-terracotta-dark hover:border-terracotta-200 hover:bg-terracotta-50 disabled:opacity-60"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  );
}
