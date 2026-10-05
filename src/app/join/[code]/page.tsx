import Link from "next/link";
import { Users } from "lucide-react";
import { redirect } from "next/navigation";
import { getOptionalMember } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { normalizeInviteCode } from "@/lib/household";
import { JoinHouseholdButton } from "@/components/JoinHouseholdButton";

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const user = await getOptionalMember();
  // Come back here after logging in (or signing up).
  if (!user) redirect(`/login?next=${encodeURIComponent(`/join/${code}`)}`);
  const t = await getDictionary();
  const household = await prisma.household.findUnique({
    where: { inviteCode: normalizeInviteCode(code) },
    include: { members: { orderBy: { createdAt: "asc" }, select: { name: true, email: true } } },
  });
  const alone = (await prisma.user.count({ where: { householdId: user.householdId } })) === 1;

  return (
    <div className="mx-auto min-h-screen max-w-lg bg-cream px-4 pt-10">
      <div className="rounded-3xl bg-forest px-6 py-8 text-center text-cream">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-cream/12">
          <Users className="h-7 w-7" />
        </span>
        <h1 className="mt-4 font-serif text-2xl font-semibold">{t.household.invitedTitle}</h1>
        {!household ? (
          <p className="mt-2 text-sm text-cream/80">{t.household.invalidInvite}</p>
        ) : household.id === user.householdId ? (
          <p className="mt-2 text-sm text-cream/80">{t.household.alreadyMember}</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-cream/80">
              {t.household.invitedText(household.members.map((m) => m.name || m.email).join(", "))}
            </p>
            <p className="mt-4 text-xs text-cream/70">
              {alone ? t.household.confirmJoinAlone : t.household.confirmJoinShared}
            </p>
            <JoinHouseholdButton code={household.inviteCode} />
          </>
        )}
      </div>
      <Link href="/profile" className="mt-4 block text-center text-sm font-medium text-muted hover:text-ink">
        {t.categories.back}
      </Link>
    </div>
  );
}
