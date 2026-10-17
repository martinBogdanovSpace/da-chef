import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { getLegal } from "@/lib/legal";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const doc = getLegal("terms", await getLocale());
  return { title: `${doc.title} · da chef`, description: doc.intro };
}

export default function TermsPage() {
  return <LegalPage kind="terms" />;
}
