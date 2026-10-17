import { NextResponse } from "next/server";
import { getDictionary } from "@/lib/i18n/server";
import { clientIp, isOverLimit } from "@/lib/rateLimit";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/authInput";
import { resetPassword } from "@/lib/passwordReset";

export async function POST(req: Request) {
  const t = await getDictionary();
  const body = (await req.json().catch(() => ({}))) as { token?: unknown; password?: unknown };
  if (typeof body.token !== "string" || !body.token || typeof body.password !== "string") {
    return NextResponse.json({ error: t.reset.invalidLink }, { status: 400 });
  }
  if (body.password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json({ error: t.auth.passwordTooShort }, { status: 400 });
  }
  if (body.password.length > MAX_PASSWORD_LENGTH) {
    return NextResponse.json({ error: t.auth.passwordTooLong }, { status: 400 });
  }
  if (await isOverLimit(`reset-confirm-ip:${clientIp(req.headers)}`, 20, 60 * 60_000)) {
    return NextResponse.json({ error: t.auth.tooManyAttempts }, { status: 429 });
  }
  if (!(await resetPassword(body.token, body.password))) {
    return NextResponse.json({ error: t.reset.invalidLink }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
