"use client";

import { useState } from "react";
import Link from "next/link";
import { ChefHat } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

const inputClass =
  "mt-1 w-full rounded-xl border border-line-strong bg-surface px-4 py-3 text-base text-ink placeholder:text-faint focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15";

export default function ForgotPasswordPage() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await fetch("/api/password-reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    }).catch(() => null);

    setLoading(false);
    if (!res?.ok) {
      const body = await res?.json().catch(() => ({}));
      setError(body?.error ?? t.common.somethingWrong);
      return;
    }
    setSent(true);
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-cream px-6 py-12">
      <div className="absolute right-4 top-4">
        <LanguageSwitcher />
      </div>
      <div className="w-full max-w-sm">
        <div className="flex justify-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-forest text-white">
            <ChefHat className="h-6 w-6" />
          </span>
        </div>
        <h1 className="mt-4 text-center font-serif text-3xl font-semibold tracking-tight text-ink">
          {t.reset.forgotTitle}
        </h1>

        {sent ? (
          <p className="mt-6 rounded-xl bg-forest-50 px-4 py-3 text-center text-sm text-forest">
            {t.reset.sent.replace("{email}", email.trim())}
          </p>
        ) : (
          <>
            <p className="mt-1 text-center text-sm text-muted">{t.reset.forgotSubtitle}</p>
            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-ink-soft">
                  {t.auth.email}
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                  placeholder={t.auth.emailPlaceholder}
                />
              </div>

              {error && <p className="text-sm font-medium text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-forest py-3 text-base font-semibold text-white shadow-sm transition hover:bg-forest-dark disabled:opacity-60"
              >
                {loading ? t.reset.sending : t.reset.sendLink}
              </button>
            </form>
          </>
        )}

        <p className="mt-6 text-center text-sm text-muted">
          <Link href="/login" className="font-semibold text-terracotta hover:text-terracotta-dark">
            {t.reset.backToLogin}
          </Link>
        </p>
      </div>
    </main>
  );
}
