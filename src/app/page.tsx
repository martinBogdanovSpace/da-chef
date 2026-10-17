import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOptionalMember } from "@/lib/session";
import { getDictionary } from "@/lib/i18n/server";
import { Landing } from "@/components/Landing";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return {
    title: t.landing.metaTitle,
    description: t.landing.subtitle,
    openGraph: { title: t.landing.metaTitle, description: t.landing.subtitle, siteName: "da chef", type: "website" },
  };
}

// Signed in: straight to the recipes. Otherwise, the front page.
export default async function Home({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const member = await getOptionalMember();
  if (member) redirect("/recipes");
  const { deleted } = await searchParams;
  return <Landing deleted={deleted === "1"} />;
}
