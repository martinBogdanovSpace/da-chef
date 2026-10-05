import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export type Member = { id: string; name: string | null; email: string; householdId: string };

// Looked up per request (not stored in the session), since joining a household changes it.
const getMember = cache(async (): Promise<Member | null> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  return prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, householdId: true },
  });
});

// For pages: sends signed-out visitors to the login page.
export async function requireUser(): Promise<Member> {
  const member = await getMember();
  if (!member) redirect("/login");
  return member;
}

// For server actions and API routes: throws instead of redirecting.
export async function requireMember(): Promise<Member> {
  const member = await getMember();
  if (!member) throw new Error("Not authenticated");
  return member;
}

export async function getOptionalMember(): Promise<Member | null> {
  return getMember();
}
