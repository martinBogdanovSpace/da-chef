import Link from "next/link";
import { ChefHat } from "lucide-react";
import { getDictionary } from "@/lib/i18n/server";

export default async function NotFound() {
  const t = await getDictionary();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-cream px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-forest text-white">
        <ChefHat className="h-6 w-6" />
      </span>
      <h1 className="mt-4 font-serif text-3xl font-semibold tracking-tight text-ink">{t.errors.notFoundTitle}</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">{t.errors.notFoundBody}</p>
      <Link
        href="/"
        className="mt-8 rounded-xl bg-forest px-6 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-forest-dark"
      >
        {t.errors.home}
      </Link>
    </main>
  );
}
