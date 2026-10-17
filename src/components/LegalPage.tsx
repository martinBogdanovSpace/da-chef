import Link from "next/link";
import { getLegal, LEGAL_UPDATED } from "@/lib/legal";
import { getDictionary, getLocale } from "@/lib/i18n/server";
import { Logo } from "@/components/Logo";

// A public, readable page for the privacy policy or the terms.
export async function LegalPage({ kind }: { kind: "privacy" | "terms" }) {
  const [locale, t] = await Promise.all([getLocale(), getDictionary()]);
  const doc = getLegal(kind, locale);
  const updated = new Date(`${LEGAL_UPDATED}T00:00:00Z`).toLocaleDateString(t.meta.intlLocale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <main className="min-h-screen bg-cream">
      <div className="mx-auto max-w-[680px] px-5 pb-20 pt-6 md:pt-10">
        <Link href="/" className="inline-flex">
          <Logo />
        </Link>
        <h1 className="mt-10 font-serif text-[42px] font-medium leading-tight tracking-tight">{doc.title}</h1>
        <p className="mt-2 text-sm text-subtle">{t.legal.updated(updated)}</p>
        <p className="mt-6 font-serif text-xl italic leading-relaxed text-muted">{doc.intro}</p>

        {doc.sections.map((section) => (
          <section key={section.heading} className="mt-10">
            <h2 className="font-serif text-2xl font-medium">{section.heading}</h2>
            {section.paragraphs?.map((p) => (
              <p key={p} className="mt-3 text-[17px] leading-relaxed">
                {p}
              </p>
            ))}
            {section.items && (
              <ul className="mt-3 space-y-2.5">
                {section.items.map((item) => (
                  <li key={item} className="relative pl-5 text-[17px] leading-relaxed">
                    <span aria-hidden="true" className="absolute left-0 top-[0.7em] h-1.5 w-1.5 rounded-full bg-chef" />
                    {item}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}

        <nav className="mt-14 flex gap-6 border-t border-line pt-5 text-sm font-medium">
          <Link href={kind === "privacy" ? "/terms" : "/privacy"} className="text-ember hover:underline">
            {kind === "privacy" ? t.legal.terms : t.legal.privacy}
          </Link>
          <Link href="/" className="text-ink-soft hover:underline">
            {t.errors.home}
          </Link>
        </nav>
      </div>
    </main>
  );
}

// The two links, for footers and the sign-up form.
export function LegalLinks({ privacy, terms, className }: { privacy: string; terms: string; className?: string }) {
  return (
    <span className={`flex gap-4 ${className ?? ""}`}>
      <Link href="/privacy" className="hover:text-ink hover:underline">
        {privacy}
      </Link>
      <Link href="/terms" className="hover:text-ink hover:underline">
        {terms}
      </Link>
    </span>
  );
}
