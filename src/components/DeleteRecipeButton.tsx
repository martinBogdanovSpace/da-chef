"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteRecipe } from "@/app/(app)/recipes/actions";
import { useT } from "@/lib/i18n/client";
import { Sheet } from "@/components/Sheet";

export function DeleteRecipeButton({ id, title }: { id: string; title: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t.recipes.delete}
        title={t.recipes.delete}
        className="flex h-11 w-11 items-center justify-center rounded-full text-danger hover:bg-ember-50"
      >
        <Trash2 className="h-5 w-5" strokeWidth={1.75} />
      </button>
      {open && (
        <Sheet title={t.recipes.confirmDeleteTitle(title)} onClose={() => !pending && setOpen(false)}>
          <p className="text-[15px] leading-relaxed text-muted">{t.recipes.confirmDeleteBody}</p>
          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setPending(true);
                deleteRecipe(id);
              }}
              className="h-[54px] rounded-[14px] bg-danger text-base font-semibold text-cream hover:bg-[#931c13] disabled:opacity-60"
            >
              {pending ? t.recipes.deleting : t.recipes.delete}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setOpen(false)}
              className="h-[50px] rounded-[14px] border border-line-strong text-[15px] font-medium hover:bg-cream-200"
            >
              {t.common.cancel}
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
