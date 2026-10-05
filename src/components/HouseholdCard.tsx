"use client";

import { useState, useTransition } from "react";
import { Check, LogOut, RefreshCw, Share2, Users } from "lucide-react";
import { joinHousehold, leaveHousehold, regenerateInviteCode } from "@/app/(app)/profile/household/actions";
import { useT } from "@/lib/i18n/client";
import { shareOrCopy } from "@/lib/share";

type Props = {
  members: { id: string; name: string | null; email: string }[];
  currentUserId: string;
  inviteCode: string;
};

export function HouseholdCard({ members, currentUserId, inviteCode }: Props) {
  const t = useT();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();
  const alone = members.length === 1;

  async function share() {
    const link = `${window.location.origin}/join/${inviteCode}`;
    const result = await shareOrCopy(t.household.inviteText(link));
    if (result === "copied") {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  function join(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    if (!confirm(alone ? t.household.confirmJoinAlone : t.household.confirmJoinShared)) return;
    setError(null);
    startTransition(async () => {
      const result = await joinHousehold(code);
      if (result?.error) setError(t.household[result.error]);
    });
  }

  return (
    <section className="mt-6 rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <Users className="h-5 w-5 text-forest" />
        <h2 className="font-serif text-xl font-semibold text-ink">{t.household.title}</h2>
      </div>
      <p className="mt-1 text-sm text-muted">{t.household.hint}</p>

      <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-subtle">
        {t.household.members(members.length)}
      </p>
      <ul className="mt-2 space-y-1.5">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-2 text-[15px] text-ink">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-forest-50 text-sm font-semibold text-forest">
              {(m.name || m.email).charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 truncate">
              {m.name || m.email}
              {m.id === currentUserId && <span className="text-subtle"> ({t.household.you})</span>}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-5 rounded-xl bg-cream px-4 py-3">
        <p className="text-sm font-semibold text-ink-soft">{t.household.inviteTitle}</p>
        <p className="mt-0.5 text-xs text-subtle">{t.household.inviteHint}</p>
        <div className="mt-3 flex items-center gap-2">
          <code className="rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-base font-semibold tracking-widest text-ink">
            {inviteCode}
          </code>
          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              if (confirm(t.household.confirmNewCode)) startTransition(() => regenerateInviteCode());
            }}
            aria-label={t.household.newCode}
            title={t.household.newCode}
            className="rounded-lg p-2 text-subtle hover:bg-cream-200 hover:text-ink-soft disabled:opacity-50"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={share}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-forest py-2.5 text-sm font-semibold text-cream hover:bg-forest-dark"
        >
          {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
          {copied ? t.household.copied : t.household.shareInvite}
        </button>
      </div>

      <form onSubmit={join} className="mt-5">
        <p className="text-sm font-semibold text-ink-soft">{t.household.joinTitle}</p>
        <div className="mt-2 flex gap-2">
          <input
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setError(null);
            }}
            maxLength={12}
            autoCapitalize="characters"
            placeholder={t.household.codePlaceholder}
            aria-label={t.household.codePlaceholder}
            className="min-w-0 flex-1 rounded-xl border border-line-strong bg-surface px-3 py-2 font-mono text-base uppercase tracking-widest text-ink placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-faint focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
          />
          <button
            type="submit"
            disabled={isPending || !code.trim()}
            className="rounded-xl border border-forest px-4 text-sm font-semibold text-forest hover:bg-forest-50 disabled:opacity-50"
          >
            {isPending ? t.household.joining : t.household.join}
          </button>
        </div>
        {error && <p className="mt-1.5 text-sm font-medium text-terracotta-dark">{error}</p>}
      </form>

      {!alone && (
        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            if (confirm(t.household.confirmLeave)) startTransition(() => leaveHousehold());
          }}
          className="mt-5 flex items-center gap-1.5 text-sm font-semibold text-terracotta-dark hover:underline disabled:opacity-50"
        >
          <LogOut className="h-4 w-4" />
          {t.household.leave}
        </button>
      )}
    </section>
  );
}
