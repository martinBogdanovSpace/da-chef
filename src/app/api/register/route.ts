import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { createHousehold } from "@/lib/household";

export async function POST(req: Request) {
  const t = await getDictionary();
  const { email, password, name } = await req.json();

  if (!email || typeof email !== "string" || !password || typeof password !== "string") {
    return NextResponse.json({ error: t.auth.emailPasswordRequired }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: t.auth.passwordTooShort }, { status: 400 });
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: t.auth.emailTaken }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const household = await createHousehold(t.categories.defaults);
  const user = await prisma.user.create({
    data: { email, passwordHash, name: typeof name === "string" ? name : null, householdId: household.id },
  });

  return NextResponse.json({ id: user.id, email: user.email });
}
