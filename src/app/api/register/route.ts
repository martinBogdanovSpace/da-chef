import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { createHousehold } from "@/lib/household";
import { clientIp, isOverLimit } from "@/lib/rateLimit";
import { MAX_NAME_LENGTH, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, normalizeEmail } from "@/lib/authInput";

const SIGNUP_WINDOW_MS = 60 * 60_000;
const SIGNUPS_PER_IP = 5;

export async function POST(req: Request) {
  const t = await getDictionary();
  const body = (await req.json().catch(() => ({}))) as { email?: unknown; password?: unknown; name?: unknown };

  if (!body.email || typeof body.password !== "string" || !body.password) {
    return NextResponse.json({ error: t.auth.emailPasswordRequired }, { status: 400 });
  }
  const email = normalizeEmail(body.email);
  if (!email) {
    return NextResponse.json({ error: t.auth.invalidEmail }, { status: 400 });
  }
  const password = body.password;
  if (password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json({ error: t.auth.passwordTooShort }, { status: 400 });
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return NextResponse.json({ error: t.auth.passwordTooLong }, { status: 400 });
  }
  const name = typeof body.name === "string" ? body.name.trim().slice(0, MAX_NAME_LENGTH) || null : null;

  if (await isOverLimit(`signup-ip:${clientIp(req.headers)}`, SIGNUPS_PER_IP, SIGNUP_WINDOW_MS)) {
    return NextResponse.json({ error: t.auth.tooManyAttempts }, { status: 429 });
  }

  const existing = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json({ error: t.auth.emailTaken }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const household = await createHousehold(t.categories.defaults);
  try {
    const user = await prisma.user.create({
      data: { email, passwordHash, name, householdId: household.id },
    });
    return NextResponse.json({ id: user.id, email: user.email });
  } catch (err) {
    // Two sign-ups with the same email at once: the second loses on the unique index.
    await prisma.household.delete({ where: { id: household.id } }).catch(() => {});
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json({ error: t.auth.emailTaken }, { status: 409 });
    }
    throw err;
  }
}
