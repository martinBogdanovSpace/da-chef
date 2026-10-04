"use client";

import { signOut } from "next-auth/react";
import { LogOut } from "lucide-react";
import { useT } from "@/lib/i18n/client";

export function SignOutButton() {
  const t = useT();

  return (
    <button
      onClick={() => signOut({ callbackUrl: "/login" })}
      className="flex items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 py-2 text-sm font-medium text-ink-soft hover:bg-cream"
    >
      <LogOut className="h-4 w-4" />
      {t.profile.logOut}
    </button>
  );
}
