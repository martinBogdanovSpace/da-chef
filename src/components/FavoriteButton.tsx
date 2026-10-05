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
      className="flex items-center justify-center rounded-full bg-cream/12 p-2.5 text-cream transition hover:bg-cream/20 active:scale-90"
    >
      <Heart className={`h-5 w-5 ${optimistic ? "fill-terracotta-300 text-terracotta-300" : ""}`} />
    </button>
  );
}
