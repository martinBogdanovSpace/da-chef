import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isLlmConfigured, streamChat, type ChatMessage } from "@/lib/llm";
import { getDictionary } from "@/lib/i18n/server";
import { buildSystemPrompt } from "@/lib/chatPrompt";

const MAX_MESSAGES = 20;
const MAX_MESSAGE_LENGTH = 2000;
const RATE_LIMIT = 15;
const RATE_WINDOW_MS = 60_000;

// Best-effort per-user limit; resets on server restart and is per-instance when hosted.
const recentRequests = new Map<string, number[]>();

function isRateLimited(userId: string) {
  const now = Date.now();
  const timestamps = (recentRequests.get(userId) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_LIMIT) {
    recentRequests.set(userId, timestamps);
    return true;
  }
  timestamps.push(now);
  recentRequests.set(userId, timestamps);
  return false;
}

type Body = {
  messages?: { role?: string; content?: string }[];
  recipeDraft?: string;
};

export async function POST(req: Request) {
  const t = await getDictionary();
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: t.chat.notAuthenticated }, { status: 401 });
  }
  if (!isLlmConfigured()) {
    return NextResponse.json({ error: t.chat.notConfigured }, { status: 503 });
  }
  if (isRateLimited(session.user.id)) {
    return NextResponse.json({ error: t.chat.rateLimited }, { status: 429 });
  }

  const body = (await req.json().catch(() => ({}))) as Body;
  const history: ChatMessage[] = (body.messages ?? [])
    .filter(
      (m): m is { role: "user" | "assistant"; content: string } =>
        (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim() !== ""
    )
    .slice(-MAX_MESSAGES)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_MESSAGE_LENGTH) }));

  if (history.length === 0 || history[history.length - 1].role !== "user") {
    return NextResponse.json({ error: t.chat.emptyQuestion }, { status: 400 });
  }

  const draft = typeof body.recipeDraft === "string" ? body.recipeDraft.slice(0, 4000) : "";
  const system = buildSystemPrompt(t.meta.languageName, draft);

  try {
    const stream = await streamChat([{ role: "system", content: system }, ...history]);
    return new Response(stream, {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: t.chat.unavailable }, { status: 502 });
  }
}
