import Link from "next/link";
import { getDictionary } from "@/lib/i18n/server";
import { LogoMark } from "@/components/Logo";

export default async function NotFound() {
  const t = await getDictionary();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-cream px-6 py-12 text-center">
      <span className="flex h-[120px] w-[120px] items-center justify-center rounded-full bg-[#fffbf5] shadow-[inset_0_0_0_10px_#f3e6d3,inset_0_0_0_11px_#e3d5c6]">
        <LogoMark size={56} />
      </span>
      <h1 className="mt-6 font-serif text-[28px] font-medium">{t.errors.notFoundTitle}</h1>
      <p className="mt-2.5 max-w-xs text-[15px] leading-relaxed text-subtle">{t.errors.notFoundBody}</p>
      <Link
        href="/"
        className="mt-7 flex h-[52px] items-center rounded-[14px] bg-ember px-6 text-base font-semibold text-cream hover:bg-ember-dark"
      >
        {t.errors.home}
      </Link>
    </main>
  );
}
