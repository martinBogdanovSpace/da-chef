"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChefHat } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { nextPath, withNext } from "@/lib/nextPath";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

const inputClass =
  "mt-1 w-full rounded-xl border border-line-strong bg-surface px-4 py-3 text-base text-ink placeholder:text-faint focus:border-ember focus:outline-none focus:ring-2 focus:ring-ember/15";

export default function LoginPage() {
  const t = useT();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const res = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    setLoading(false);
    if (res?.error) {
      setError(res.code === "rate_limited" ? t.auth.tooManyAttempts : t.auth.invalidCredentials);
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
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ember text-cream">
            <ChefHat className="h-6 w-6" />
          </span>
        </div>
        <h1 className="mt-4 text-center font-serif text-3xl font-semibold tracking-tight text-ink">
          {t.auth.welcomeBack}
        </h1>
        <p className="mt-1 text-center text-sm text-muted">{t.auth.loginSubtitle}</p>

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
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-ink-soft">
              {t.auth.password}
            </label>
            <input
              id="password"
              type="password"
              maxLength={128}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
              placeholder="••••••••"
            />
            <Link
              href="/forgot-password"
              className="mt-2 inline-block text-sm font-medium text-chef hover:text-chef-dark">
              {t.reset.forgotLink}
            </Link>
          </div>

          {error && <p className="text-sm font-medium text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-ember py-3 text-base font-semibold text-cream shadow-sm transition hover:bg-ember-dark disabled:opacity-60"
          >
            {loading ? t.auth.loggingIn : t.auth.logIn}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          {t.auth.noAccount}{" "}
          <Link
            href="/signup"
            onClick={(e) => {
              e.preventDefault();
              router.push(withNext("/signup"));
            }}
            className="font-semibold text-chef hover:text-chef-dark">
            {t.auth.signUp}
          </Link>
        </p>
      </div>
    </main>
  );
}
