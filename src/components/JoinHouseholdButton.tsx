"use client";

import { useState, useTransition } from "react";
import { joinHousehold } from "@/app/(app)/profile/household/actions";
import { useT } from "@/lib/i18n/client";

export function JoinHouseholdButton({ code }: { code: string }) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <>
      <button
        type="button"
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            const result = await joinHousehold(code);
            if (result?.error) setError(t.household[result.error]);
          })
        }
        className="mt-5 w-full rounded-xl bg-cream py-3 text-base font-semibold text-forest hover:bg-cream-200 disabled:opacity-60"
      >
        {isPending ? t.household.joining : t.household.acceptInvite}
      </button>
      {error && <p className="mt-2 text-sm text-terracotta-200">{error}</p>}
    </>
  );
}
