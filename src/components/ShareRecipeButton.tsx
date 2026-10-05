"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Check, Globe, Lock, Share2 } from "lucide-react";
import { setPublic } from "@/app/(app)/recipes/actions";
import { useT } from "@/lib/i18n/client";
import { shareOrCopy } from "@/lib/share";
import { Sheet } from "@/components/Sheet";

export function ShareRecipeButton({ id, title, isPublic }: { id: string; title: string; isPublic: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [optimisticPublic, setOptimisticPublic] = useOptimistic(isPublic);

  function change(next: boolean) {
    startTransition(async () => {
      setOptimisticPublic(next);
      await setPublic(id, next);
    });
  }

  async function share() {
    const result = await shareOrCopy(t.sharing.shareText(title), `${window.location.origin}/r/${id}`);
    if (result === "copied") {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t.sharing.share}
        title={t.sharing.share}
        className="flex items-center justify-center rounded-full border border-line-strong bg-surface p-2 text-ink-soft hover:bg-cream-200"
      >
        <Share2 className="h-4 w-4" />
      </button>

      {open && (
        <Sheet title={t.sharing.title} subtitle={title} onClose={() => setOpen(false)}>
          {optimisticPublic ? (
            <>
              <p className="flex items-start gap-2 text-sm text-muted">
                <Globe className="mt-0.5 h-4 w-4 shrink-0 text-forest" />
                {t.sharing.publicHint}
              </p>
              <button
                type="button"
                onClick={share}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-forest py-3 text-base font-semibold text-cream hover:bg-forest-dark"
              >
                {copied ? <Check className="h-5 w-5" /> : <Share2 className="h-5 w-5" />}
                {copied ? t.sharing.copied : t.sharing.shareLink}
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => change(false)}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-line-strong py-2.5 text-sm font-semibold text-ink-soft hover:bg-cream disabled:opacity-50"
              >
                <Lock className="h-4 w-4" />
                {t.sharing.makePrivate}
              </button>
            </>
          ) : (
            <>
              <p className="flex items-start gap-2 text-sm text-muted">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-subtle" />
                {t.sharing.privateHint}
              </p>
              <button
                type="button"
                disabled={isPending}
                onClick={() => change(true)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-forest py-3 text-base font-semibold text-cream hover:bg-forest-dark disabled:opacity-50"
              >
                <Globe className="h-5 w-5" />
                {t.sharing.makePublic}
              </button>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
