"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import { nextPath, withNext } from "@/lib/nextPath";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Logo } from "@/components/Logo";

const inputClass =
  "mt-1 w-full rounded-xl border border-line-strong bg-surface px-4 py-3 text-base text-ink placeholder:text-faint focus:border-ember focus:outline-none focus:ring-2 focus:ring-ember/15";

export default function SignupPage() {
  const t = useT();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? t.common.somethingWrong);
      setLoading(false);
      return;
    }

    const signInRes = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    setLoading(false);
    if (signInRes?.error) {
      setError(t.auth.signupLoginFailed);
      return;
    }
    router.push(nextPath());
    router.refresh();
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-cream px-6 py-12">
      <div className="absolute right-4 top-4">
        <LanguageSwitcher />
      </div>
      <div className="w-full max-w-sm">
        <div className="flex justify-center">
          <Logo />
        </div>
        <h1 className="mt-7 text-center font-serif text-[34px] leading-tight font-medium tracking-tight text-ink">
          {t.auth.createAccount}
        </h1>
        <p className="mt-1 text-center text-sm text-muted">{t.auth.signupSubtitle}</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-ink-soft">
              {t.auth.name}
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
              placeholder={t.auth.namePlaceholder}
            />
          </div>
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
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-ink-soft">
              {t.auth.password}
            </label>
            <input
              id="password"
              type="password"
              maxLength={128}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
              placeholder={t.auth.passwordPlaceholder}
            />
          </div>

          {error && <p className="text-sm font-medium text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-ember py-3 text-base font-semibold text-cream shadow-sm transition hover:bg-ember-dark disabled:opacity-60"
          >
            {loading ? t.auth.creatingAccount : t.auth.signUp}
          </button>
          <p className="text-center text-xs leading-relaxed text-subtle">
            {t.legal.signupConsent[0]}
            <Link href="/terms" className="font-medium text-ink-soft underline underline-offset-2 hover:text-ink">
              {t.legal.signupConsent[1]}
            </Link>
            {t.legal.signupConsent[2]}
            <Link href="/privacy" className="font-medium text-ink-soft underline underline-offset-2 hover:text-ink">
              {t.legal.signupConsent[3]}
            </Link>
            {t.legal.signupConsent[4]}
          </p>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          {t.auth.haveAccount}{" "}
          <Link
            href="/login"
            onClick={(e) => {
              e.preventDefault();
              router.push(withNext("/login"));
            }}
            className="font-semibold text-chef hover:text-chef-dark">
            {t.auth.logIn}
          </Link>
        </p>
      </div>
    </main>
  );
}
