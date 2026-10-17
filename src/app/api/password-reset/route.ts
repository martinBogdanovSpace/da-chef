import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getDictionary } from "@/lib/i18n/server";
import { clientIp, isOverLimit } from "@/lib/rateLimit";
import { normalizeEmail } from "@/lib/authInput";
import { appUrl, isEmailConfigured, sendEmail } from "@/lib/email";
import { createResetToken } from "@/lib/passwordReset";

const WINDOW_MS = 60 * 60_000;
const REQUESTS_PER_IP = 10;
const REQUESTS_PER_EMAIL = 3;

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

// Emails a reset link. Answers the same whether or not the account exists, so the form can't be
// used to find out who has one.
export async function POST(req: Request) {
  const t = await getDictionary();
  if (!isEmailConfigured()) {
    return NextResponse.json({ error: t.reset.notConfigured }, { status: 503 });
  }
  const body = (await req.json().catch(() => ({}))) as { email?: unknown };
  const email = normalizeEmail(body.email);
  if (!email) {
    return NextResponse.json({ error: t.auth.invalidEmail }, { status: 400 });
  }
  if (
    (await isOverLimit(`reset-ip:${clientIp(req.headers)}`, REQUESTS_PER_IP, WINDOW_MS)) ||
    (await isOverLimit(`reset-email:${email}`, REQUESTS_PER_EMAIL, WINDOW_MS))
  ) {
    return NextResponse.json({ error: t.auth.tooManyAttempts }, { status: 429 });
  }

  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, email: true, name: true },
  });
  if (user) {
    const link = `${appUrl(req)}/reset-password?token=${await createResetToken(user.id)}`;
    const greeting = user.name ? t.reset.emailGreetingName.replace("{name}", user.name) : t.reset.emailGreeting;
    try {
      await sendEmail({
        to: user.email,
        subject: t.reset.emailSubject,
        text: `${greeting}\n\n${t.reset.emailBody}\n\n${link}\n\n${t.reset.emailIgnore}`,
        html: `<p>${escapeHtml(greeting)}</p><p>${escapeHtml(t.reset.emailBody)}</p><p><a href="${link}">${escapeHtml(t.reset.emailButton)}</a></p><p style="color:#6e695f">${escapeHtml(t.reset.emailIgnore)}</p>`,
      });
    } catch (err) {
      console.error(err);
      return NextResponse.json({ error: t.common.somethingWrong }, { status: 502 });
    }
  }
  return NextResponse.json({ ok: true });
}
