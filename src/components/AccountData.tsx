"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { ChevronRight, CircleAlert, Download, FileText, Shield, Trash2 } from "lucide-react";
import { deleteAccount } from "@/app/(app)/profile/actions";
import { useT } from "@/lib/i18n/client";
import { Sheet } from "@/components/Sheet";

// "Your data" on the profile: download it, read the policies, delete the account.
export function AccountData({ sharedHousehold }: { sharedHousehold: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const rowClass = "group flex h-14 items-center gap-3";

  function confirm(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const result = await deleteAccount(password);
        if ("error" in result) {
          setError(t.account.wrongPassword);
          return;
        }
        await signOut({ callbackUrl: "/?deleted=1" });
      } catch {
        setError(t.common.somethingWrong);
      }
    });
  }

  return (
    <section className="mt-10">
      <h2 className="font-serif text-2xl font-medium">{t.account.title}</h2>
      <ul className="mt-2">
        <li className="border-b border-line">
          {/* A plain link: the browser downloads the file the route returns. */}
          <a href="/api/export" download className={rowClass}>
            <Download className="h-5 w-5 text-ember" strokeWidth={1.75} />
            <span className="flex-1 text-[17px] group-hover:text-ember">{t.account.download}</span>
          </a>
        </li>
        <li className="border-b border-line">
          <Link href="/privacy" className={rowClass}>
            <Shield className="h-5 w-5 text-ember" strokeWidth={1.75} />
            <span className="flex-1 text-[17px] group-hover:text-ember">{t.legal.privacy}</span>
            <ChevronRight className="h-5 w-5 text-faint" />
          </Link>
        </li>
        <li className="border-b border-line">
          <Link href="/terms" className={rowClass}>
            <FileText className="h-5 w-5 text-ember" strokeWidth={1.75} />
            <span className="flex-1 text-[17px] group-hover:text-ember">{t.legal.terms}</span>
            <ChevronRight className="h-5 w-5 text-faint" />
          </Link>
        </li>
        <li>
          <button type="button" onClick={() => setOpen(true)} className={`${rowClass} w-full text-left text-danger`}>
            <Trash2 className="h-5 w-5" strokeWidth={1.75} />
            <span className="flex-1 text-[17px] hover:underline">{t.account.delete}</span>
          </button>
        </li>
      </ul>

      {open && (
        <Sheet title={t.account.deleteTitle} onClose={() => !pending && setOpen(false)}>
          <p className="text-[15px] leading-relaxed text-muted">
            {sharedHousehold ? t.account.deleteShared : t.account.deleteAlone}
          </p>
          <form onSubmit={confirm} className="mt-5">
            <label htmlFor="delete-password" className="block text-[13px] font-semibold text-ink-soft">
              {t.account.confirmPassword}
            </label>
            <input
              id="delete-password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={128}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              aria-invalid={error !== null}
              aria-describedby={error ? "delete-error" : undefined}
              className={`mt-1.5 h-12 w-full rounded-[14px] border bg-surface px-4 text-base focus:outline-none focus:ring-2 focus:ring-ember/15 ${
                error ? "border-[1.5px] border-danger" : "border-line-strong focus:border-ember"
              }`}
            />
            {error && (
              <p id="delete-error" role="alert" className="mt-1.5 flex items-center gap-1.5 text-[13px] font-medium text-danger">
                <CircleAlert className="h-3.5 w-3.5" />
                {error}
              </p>
            )}
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="submit"
                disabled={pending || !password}
                className="h-[54px] rounded-[14px] bg-danger text-base font-semibold text-cream hover:bg-[#931c13] disabled:opacity-60"
              >
                {pending ? t.account.deleting : t.account.deleteForever}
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
          </form>
        </Sheet>
      )}
    </section>
  );
}
