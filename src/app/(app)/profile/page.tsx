import Link from "next/link";
import { Carrot, ChevronRight, Tags } from "lucide-react";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { HouseholdCard } from "@/components/HouseholdCard";
import { getDictionary } from "@/lib/i18n/server";
import { SignOutButton } from "@/components/SignOutButton";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export default async function ProfilePage() {
  const user = await requireUser();
  const t = await getDictionary();
  const household = await prisma.household.findUniqueOrThrow({
    where: { id: user.householdId },
    include: { members: { orderBy: { createdAt: "asc" }, select: { id: true, name: true, email: true } } },
  });

  return (
    <div className="mx-auto max-w-lg px-4 pt-8">
      <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink">{t.profile.title}</h1>
      <div className="mt-6 rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <p className="text-sm font-medium text-muted">{t.auth.name}</p>
        <p className="text-base text-ink">{user.name || "—"}</p>
        <p className="mt-4 text-sm font-medium text-muted">{t.auth.email}</p>
        <p className="text-base text-ink">{user.email}</p>
      </div>
      <Link
        href="/profile/categories"
        className="mt-4 flex items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm hover:bg-cream"
      >
        <Tags className="h-5 w-5 text-forest" />
        <span className="flex-1 text-base font-medium text-ink">{t.categories.title}</span>
        <ChevronRight className="h-5 w-5 text-subtle" />
      </Link>
      <Link
        href="/profile/ingredients"
        className="mt-3 flex items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-4 shadow-sm hover:bg-cream"
      >
        <Carrot className="h-5 w-5 text-forest" />
        <span className="flex-1 text-base font-medium text-ink">{t.ingredients.title}</span>
        <ChevronRight className="h-5 w-5 text-subtle" />
      </Link>
      <HouseholdCard members={household.members} currentUserId={user.id} inviteCode={household.inviteCode} />
      <div className="mt-6">
        <p className="text-sm font-medium text-muted">{t.profile.language}</p>
        <div className="mt-2">
          <LanguageSwitcher />
        </div>
      </div>
      <div className="mt-8">
        <SignOutButton />
      </div>
    </div>
  );
}
