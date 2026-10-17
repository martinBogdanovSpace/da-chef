import Link from "next/link";
import { CalendarDays, ChefHat, ShoppingCart, Sparkles, Users, Utensils } from "lucide-react";
import { getDictionary } from "@/lib/i18n/server";
import { Logo, LogoMark } from "@/components/Logo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

const primary =
  "flex h-[54px] items-center justify-center rounded-[14px] bg-ember px-7 text-base font-semibold text-cream hover:bg-ember-dark";
const secondary =
  "flex h-[54px] items-center justify-center rounded-[14px] border border-line-strong px-7 text-base font-medium hover:bg-cream-200";

// The public front page: what da chef is, for visitors who aren't logged in.
export async function Landing({ deleted }: { deleted: boolean }) {
  const t = await getDictionary();
  const l = t.landing;

  return (
    <div className="min-h-screen bg-cream">
      {deleted && (
        <p role="status" className="bg-ink px-5 py-3 text-center text-sm text-cream">
          {l.deleted}
        </p>
      )}

      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 md:px-10">
        <Logo />
        <nav className="flex items-center gap-1 md:gap-3">
          <Link href="/login" className="hidden h-11 items-center px-3 text-[15px] font-medium hover:text-ember sm:flex">
            {t.auth.logIn}
          </Link>
          <Link
            href="/signup"
            className="flex h-11 items-center rounded-full bg-ember px-4 text-[15px] font-semibold text-cream hover:bg-ember-dark"
          >
            {t.auth.signUp}
          </Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-8 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] md:gap-16 md:px-10 md:pb-24 md:pt-14">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ember">{l.eyebrow}</p>
            <h1 className="mt-4 font-serif text-[44px] font-medium leading-[1.04] tracking-tight md:text-[64px]">
              {l.title}
            </h1>
            <p className="mt-5 max-w-[34rem] text-lg leading-relaxed text-muted md:text-xl">{l.subtitle}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/signup" className={primary}>
                {l.start}
              </Link>
              <Link href="/login" className={secondary}>
                {l.haveAccount}
              </Link>
            </div>
            <p className="mt-4 text-sm text-subtle">{l.free}</p>
          </div>

          <HeroCard />
        </section>

        <section className="border-y border-line bg-[#fbf1e3]">
          <div className="mx-auto max-w-6xl px-5 py-16 md:px-10 md:py-20">
            <h2 className="max-w-xl font-serif text-[34px] font-medium leading-tight md:text-[42px]">{l.stepsTitle}</h2>
            <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-12">
              {l.steps.map((step, index) => (
                <li key={step.title}>
                  <span aria-hidden="true" className="font-serif text-5xl font-medium leading-none text-chef">
                    {index + 1}
                  </span>
                  <h3 className="mt-4 font-serif text-2xl font-medium">{step.title}</h3>
                  <p className="mt-2 text-[17px] leading-relaxed text-muted">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16 md:px-10 md:py-24">
          <h2 className="max-w-xl font-serif text-[34px] font-medium leading-tight md:text-[42px]">{l.featuresTitle}</h2>
          <ul className="mt-10 grid gap-x-12 gap-y-10 sm:grid-cols-2">
            {l.features.map((feature, index) => {
              const Icon = [Users, ShoppingCart, Sparkles, Utensils][index] ?? ChefHat;
              return (
                <li key={feature.title} className="flex gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ember-50 text-ember">
                    <Icon className="h-[22px] w-[22px]" strokeWidth={1.75} />
                  </span>
                  <span>
                    <h3 className="font-serif text-xl font-medium">{feature.title}</h3>
                    <p className="mt-1.5 text-[17px] leading-relaxed text-muted">{feature.text}</p>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20 md:px-10">
          <div className="flex flex-col items-center rounded-[28px] bg-cream-200 px-6 py-14 text-center md:py-16">
            <LogoMark size={64} />
            <h2 className="mt-6 max-w-2xl font-serif text-[32px] font-medium leading-tight md:text-[40px]">{l.ctaTitle}</h2>
            <p className="mt-3 max-w-lg text-[17px] leading-relaxed text-muted">{l.ctaText}</p>
            <Link href="/signup" className={`${primary} mt-8`}>
              {l.start}
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-8 md:flex-row md:items-center md:justify-between md:px-10">
          <div className="flex flex-col gap-2">
            <Logo />
            <p className="text-sm text-subtle">{l.madeIn}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4 text-sm font-medium text-ink-soft">
            <Link href="/privacy" className="hover:text-ink hover:underline">
              {t.legal.privacy}
            </Link>
            <Link href="/terms" className="hover:text-ink hover:underline">
              {t.legal.terms}
            </Link>
            <Link href="/explore" className="hover:text-ink hover:underline">
              {t.sharing.explore}
            </Link>
            <LanguageSwitcher />
          </div>
        </div>
      </footer>
    </div>
  );
}

// A planner day and the shopping totals, drawn with the app's own styles rather than a screenshot.
async function HeroCard() {
  const t = await getDictionary();
  const l = t.landing.card;
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-[440px] md:mr-0">
      <div className="rounded-[24px] border border-[#ebd9c7] bg-surface p-5 shadow-[0_18px_40px_rgba(71,14,2,0.10)]">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold tracking-[0.08em] text-ember">{l.day}</p>
            <p className="font-serif text-[40px] font-medium leading-none text-ember">17</p>
          </div>
          <span className="flex items-center gap-1.5 rounded-full bg-cream-200 px-3 py-1 text-xs font-medium text-ink-soft">
            <CalendarDays className="h-3.5 w-3.5" />
            {l.cost}
          </span>
        </div>
        <ul className="mt-4">
          {l.meals.map((meal) => (
            <li key={meal.slot} className="grid grid-cols-[84px_minmax(0,1fr)] items-baseline gap-2 border-t border-line py-3">
              <span className="text-[13px] text-subtle">{meal.slot}</span>
              <span className="font-serif text-xl font-medium">
                {meal.title}
                {meal.leftovers && (
                  <span className="ml-2 rounded-md bg-cream-300 px-1.5 py-0.5 align-[3px] font-sans text-xs font-semibold text-subtle">
                    {t.planner.leftoversTag}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <div className="rounded-[14px] bg-cream-200 px-3 py-2.5">
            <p className="text-xs text-subtle">Lidl</p>
            <p className="font-serif text-lg font-medium">31,20 €</p>
          </div>
          <div className="rounded-[14px] bg-cream-200 px-3 py-2.5">
            <p className="text-xs text-subtle">Kaufland</p>
            <p className="font-serif text-lg font-medium">33,40 €</p>
          </div>
          <div className="rounded-[14px] bg-ember-50 px-3 py-2.5">
            <p className="text-xs font-semibold text-ember">{t.shopping.prices.cheapest}</p>
            <p className="font-serif text-lg font-medium text-ember">29,10 €</p>
          </div>
        </div>
      </div>
      <div className="absolute -bottom-6 left-4 right-4 flex items-center gap-3 rounded-[14px] bg-ink px-4 py-3 text-sm text-cream shadow-[0_8px_24px_rgba(42,23,18,0.25)] md:-left-8 md:right-auto">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-chef">
          <ShoppingCart className="h-3.5 w-3.5" />
        </span>
        {l.toast}
      </div>
    </div>
  );
}
