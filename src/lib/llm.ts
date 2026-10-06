// Thin wrapper over OpenAI-compatible chat APIs. Two providers, each the other's fallback:
// Groq (fast, used first for the chat) and Gemini (big per-minute quota, used first for
// background jobs like product matching). Either works alone; set at least one API key.

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

type ProviderName = "groq" | "gemini";

type Provider = {
  name: ProviderName;
  baseUrl: string;
  apiKey: string | undefined;
  model: string;
  // Extra request fields this provider understands.
  extra: Record<string, unknown>;
};

const GROQ_URL = "https://api.groq.com/openai/v1";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

const PROVIDERS: Record<ProviderName, Provider> = {
  groq: {
    name: "groq",
    baseUrl: process.env.LLM_BASE_URL || GROQ_URL,
    apiKey: process.env.GROQ_API_KEY,
    // qwen/qwen3.8-27b writes slightly better Bulgarian, but Groq's free tier caps it at
    // 1000 output tokens/minute — too little for a full recipe.
    model: process.env.LLM_MODEL || "openai/gpt-oss-120b",
    // Groq's models "think" before answering; keep that short for faster replies.
    extra: (process.env.LLM_BASE_URL || GROQ_URL) === GROQ_URL ? { reasoning_effort: "low" } : {},
  },
  gemini: {
    name: "gemini",
    baseUrl: GEMINI_URL,
    apiKey: process.env.GEMINI_API_KEY,
    // Flash-Lite: right answers in a few seconds; the bigger Flash models are often "busy" on
    // the free tier, and asking any of them to reason ("reasoning_effort") made replies 10× slower.
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    extra: {},
  },
};

// Which provider to try first for what; the other one is the fallback.
const CHAT_ORDER: ProviderName[] = ["groq", "gemini"];
const JOB_ORDER: ProviderName[] = ["gemini", "groq"];

function available(order: ProviderName[]): Provider[] {
  return order.map((name) => PROVIDERS[name]).filter((p) => Boolean(p.apiKey));
}

export function isLlmConfigured() {
  return available(CHAT_ORDER).length > 0;
}

class ProviderBusyError extends Error {
  constructor(
    message: string,
    readonly retryAfterMs: number
  ) {
    super(message);
  }
}

// Seconds to wait from a 429/503 reply: the Retry-After header, or "try again in 2.93s".
function retryDelayMs(res: Response, body: string): number {
  const header = Number(res.headers.get("retry-after"));
  if (Number.isFinite(header) && header > 0) return header * 1000;
  const match = /try again in (?:(\d+)m)?([\d.]+)s/i.exec(body);
  if (match) return (Number(match[1] ?? 0) * 60 + Number(match[2])) * 1000;
  return 10_000;
}

async function post(provider: Provider, body: Record<string, unknown>): Promise<Response> {
  const res = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${provider.apiKey}` },
    body: JSON.stringify({ model: provider.model, ...provider.extra, ...body }),
  });
  if (res.ok) return res;
  const detail = await res.text().catch(() => "");
  const message = `${provider.name} request failed (${res.status}): ${detail.slice(0, 300)}`;
  // Rate limited (429) or overloaded (503): worth trying the other provider, or later.
  if (res.status === 429 || res.status === 503) throw new ProviderBusyError(message, retryDelayMs(res, detail));
  throw new Error(message);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Tries the providers in order. One that is busy or failing hands over to the next; when all
// are busy, waits for the soonest one while `deadline` allows, then tries again.
async function withFallback<T>(
  order: ProviderName[],
  deadline: number,
  attempt: (provider: Provider) => Promise<T>
): Promise<T> {
  const providers = available(order);
  if (providers.length === 0) throw new Error("No LLM provider configured (set GROQ_API_KEY or GEMINI_API_KEY)");
  for (;;) {
    let soonest = Infinity;
    let lastError: unknown;
    for (const provider of providers) {
      try {
        return await attempt(provider);
      } catch (err) {
        lastError = err;
        if (err instanceof ProviderBusyError) soonest = Math.min(soonest, err.retryAfterMs);
        console.warn(err instanceof Error ? err.message : err);
      }
    }
    const wait = soonest + 250;
    if (!Number.isFinite(soonest) || Date.now() + wait > deadline) throw lastError;
    await sleep(wait);
  }
}

// Returns a stream of plain-text chunks of the assistant's reply.
export async function streamChat(messages: ChatMessage[]): Promise<ReadableStream<Uint8Array>> {
  // The chat answers right away or not at all: no waiting out rate limits.
  const res = await withFallback(CHAT_ORDER, 0, (provider) =>
    post(provider, {
      messages,
      stream: true,
      temperature: 0.5,
      // A full recipe plus its machine-readable copy can be long, especially in Cyrillic.
      max_tokens: 3500,
    })
  );
  if (!res.body) throw new Error("LLM reply had no body");

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";

  // The provider streams Server-Sent Events; forward only the text deltas.
  return res.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const data = line.trim();
          if (!data.startsWith("data:")) continue;
          const payload = data.slice(5).trim();
          if (payload === "[DONE]") continue;
          try {
            const text = JSON.parse(payload).choices?.[0]?.delta?.content;
            if (text) controller.enqueue(encoder.encode(text));
          } catch {
            // ignore keep-alive or partial lines
          }
        }
      },
    })
  );
}

export type JsonRequestOptions = {
  maxTokens?: number;
  // How long to keep waiting when every provider is rate limited or busy before giving up.
  // 0 fails at once; background jobs can afford to wait.
  waitForRateLimitMs?: number;
};

// One-shot request for a JSON object (classification, estimates, plans). Returns the parsed object,
// or throws if no provider gives a JSON reply. The prompt must ask for a single JSON object.
export async function completeJson(messages: ChatMessage[], options: JsonRequestOptions = {}): Promise<unknown> {
  const { maxTokens = 2000, waitForRateLimitMs = 0 } = options;
  return withFallback(JOB_ORDER, Date.now() + waitForRateLimitMs, async (provider) => {
    const res = await post(provider, {
      messages,
      temperature: 0.2,
      max_tokens: maxTokens,
      response_format: { type: "json_object" },
    });
    const content: string = (await res.json()).choices?.[0]?.message?.content ?? "";
    // Tolerate code fences or stray text around the object; a bad reply falls through to the next provider.
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");
    if (start === -1 || end < start) throw new Error(`${provider.name} reply was not JSON`);
    return JSON.parse(content.slice(start, end + 1));
  });
}
