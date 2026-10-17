import Link from "next/link";
import { Carrot, ChevronRight, Tags } from "lucide-react";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { HouseholdCard } from "@/components/HouseholdCard";
import { getDictionary } from "@/lib/i18n/server";
import { SignOutButton } from "@/components/SignOutButton";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { AccountData } from "@/components/AccountData";

export default async function ProfilePage() {
  const user = await requireUser();
  const t = await getDictionary();
  const household = await prisma.household.findUniqueOrThrow({
    where: { id: user.householdId },
    include: { members: { orderBy: { createdAt: "asc" }, select: { id: true, name: true, email: true } } },
  });

  const links = [
    { href: "/profile/categories", label: t.categories.title, Icon: Tags },
    { href: "/profile/ingredients", label: t.ingredients.title, Icon: Carrot },
  ];

  return (
    <div className="mx-auto max-w-lg px-5 pt-7 md:max-w-2xl md:px-10 md:pt-10">
      <h1 className="font-serif text-[42px] font-medium leading-none tracking-tight">{t.profile.title}</h1>

      <dl className="mt-7 grid grid-cols-2 gap-4 border-y border-line-strong/70 py-4">
        <div className="min-w-0">
          <dt className="text-xs text-subtle">{t.auth.name}</dt>
          <dd className="mt-1 truncate text-[17px]">{user.name || "—"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-subtle">{t.auth.email}</dt>
          <dd className="mt-1 truncate text-[17px]">{user.email}</dd>
        </div>
      </dl>

      <ul className="mt-4">
        {links.map(({ href, label, Icon }) => (
          <li key={href} className="border-b border-line">
            <Link href={href} className="group flex h-14 items-center gap-3">
              <Icon className="h-5 w-5 text-ember" strokeWidth={1.75} />
              <span className="flex-1 font-serif text-lg font-medium group-hover:text-ember">{label}</span>
              <ChevronRight className="h-5 w-5 text-faint" />
            </Link>
          </li>
        ))}
      </ul>

      <HouseholdCard members={household.members} currentUserId={user.id} inviteCode={household.inviteCode} />

      <AccountData sharedHousehold={household.members.length > 1} />

      <div className="mt-8">
        <p className="text-[13px] font-semibold text-ink-soft">{t.profile.language}</p>
        <div className="mt-2">
          <LanguageSwitcher />
        </div>
      </div>
      <div className="mt-8 border-t border-line pt-5">
        <SignOutButton />
      </div>
    </div>
  );
}
