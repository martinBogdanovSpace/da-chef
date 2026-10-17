"use client";

import { useOptimistic, useTransition } from "react";
import { Heart } from "lucide-react";
import { setFavorite } from "@/app/(app)/recipes/actions";
import { useT } from "@/lib/i18n/client";

export function FavoriteButton({ id, favorite }: { id: string; favorite: boolean }) {
  const t = useT();
  const [, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(favorite);

  return (
    <button
      type="button"
      onClick={() =>
        startTransition(async () => {
          setOptimistic(!optimistic);
          await setFavorite(id, !optimistic);
        })
      }
      aria-pressed={optimistic}
      aria-label={optimistic ? t.recipes.removeFavorite : t.recipes.addFavorite}
      title={optimistic ? t.recipes.removeFavorite : t.recipes.addFavorite}
      className={`flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-cream-200 active:scale-90 ${optimistic ? "text-chef" : "text-ink"}`}
    >
      <Heart className={`h-[22px] w-[22px] ${optimistic ? "fill-current" : ""}`} strokeWidth={1.75} />
    </button>
  );
}
