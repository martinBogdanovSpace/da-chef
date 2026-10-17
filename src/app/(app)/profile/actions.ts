"use server";

import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { requireMember } from "@/lib/session";
import { MAX_PASSWORD_LENGTH } from "@/lib/authInput";

export type DeleteAccountError = "wrongPassword";

// Deletes the signed-in account after checking its password. Alone in the household: the household
// and everything in it go too. Shared: the recipes this person added stay with the others (moved to
// the longest-standing other member), and only the account goes. The client signs out afterwards.
export async function deleteAccount(password: string): Promise<{ error: DeleteAccountError } | { ok: true }> {
  const member = await requireMember();
  const user = await prisma.user.findUniqueOrThrow({ where: { id: member.id } });
  if (typeof password !== "string" || password.length > MAX_PASSWORD_LENGTH || !(await bcrypt.compare(password, user.passwordHash))) {
    return { error: "wrongPassword" };
  }

  const heir = await prisma.user.findFirst({
    where: { householdId: user.householdId, id: { not: user.id } },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  await prisma.$transaction(async (tx) => {
    if (heir) {
      await tx.recipe.updateMany({ where: { userId: user.id }, data: { userId: heir.id } });
      await tx.user.delete({ where: { id: user.id } });
    } else {
      // Recipes go with the user; the household then takes everything else with it.
      await tx.user.delete({ where: { id: user.id } });
      await tx.household.delete({ where: { id: user.householdId } });
    }
    // Rate-limit records keyed by this account.
    await tx.rateLimitHit.deleteMany({
      where: { OR: [{ key: { endsWith: `:${user.id}` } }, { key: { endsWith: `:${user.email.toLowerCase()}` } }] },
    });
  });

  return { ok: true };
}
