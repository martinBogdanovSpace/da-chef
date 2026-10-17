"use client";

import { useTransition } from "react";
import { BookmarkPlus } from "lucide-react";
import { saveRecipeToMine } from "@/app/(app)/recipes/actions";
import { useT } from "@/lib/i18n/client";

// Copies someone's public recipe into the user's own recipes.
export function SaveRecipeButton({ id }: { id: string }) {
  const t = useT();
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => startTransition(() => saveRecipeToMine(id))}
      className="flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-ember text-base font-semibold text-cream hover:bg-ember-dark disabled:opacity-60"
    >
      <BookmarkPlus className="h-5 w-5" />
      {isPending ? t.sharing.saving : t.sharing.saveToMine}
    </button>
  );
}
