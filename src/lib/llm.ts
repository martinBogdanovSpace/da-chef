// Thin wrapper over an OpenAI-compatible chat API (Groq by default).
// Switching providers only requires changing LLM_BASE_URL / LLM_MODEL / the API key.

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

const GROQ_URL = "https://api.groq.com/openai/v1";
const BASE_URL = process.env.LLM_BASE_URL || GROQ_URL;
// qwen/qwen3.8-27b writes slightly better Bulgarian, but Groq's free tier caps it at
// 1000 output tokens/minute — too little for a full recipe.
const MODEL = process.env.LLM_MODEL || "openai/gpt-oss-120b";

export function isLlmConfigured() {
  return Boolean(process.env.GROQ_API_KEY);
}

// Returns a stream of plain-text chunks of the assistant's reply.
export async function streamChat(messages: ChatMessage[]): Promise<ReadableStream<Uint8Array>> {
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      stream: true,
      temperature: 0.5,
      // A full recipe plus its machine-readable copy can be long, especially in Cyrillic.
      max_tokens: 3500,
      // Groq's current models "think" before answering; keep that short for faster replies.
      ...(BASE_URL === GROQ_URL ? { reasoning_effort: "low" } : {}),
    }),
  });

  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    throw new Error(`LLM request failed (${res.status}): ${detail.slice(0, 300)}`);
  }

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
  // How long to keep waiting out the provider's rate limit (it says "try again in 3s") before
  // giving up. 0 fails at once; background jobs can afford to wait.
  waitForRateLimitMs?: number;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Seconds to wait from a 429 reply: the Retry-After header, or Groq's "try again in 2.93s".
function retryDelayMs(res: Response, body: string): number {
  const header = Number(res.headers.get("retry-after"));
  if (Number.isFinite(header) && header > 0) return header * 1000;
  const match = /try again in (?:(\d+)m)?([\d.]+)s/i.exec(body);
  if (match) return (Number(match[1] ?? 0) * 60 + Number(match[2])) * 1000;
  return 10_000;
}

// One-shot request for a JSON object (classification, estimates, plans). Returns the parsed object,
// or throws if the reply isn't JSON. The prompt must ask for a single JSON object.
export async function completeJson(messages: ChatMessage[], options: JsonRequestOptions = {}): Promise<unknown> {
  const { maxTokens = 2000, waitForRateLimitMs = 0 } = options;
  const isGroq = BASE_URL === GROQ_URL;
  const deadline = Date.now() + waitForRateLimitMs;

  for (;;) {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages,
        temperature: 0.2,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
        ...(isGroq ? { reasoning_effort: "low" } : {}),
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      if (res.status === 429) {
        const wait = retryDelayMs(res, detail) + 250;
        if (Date.now() + wait <= deadline) {
          await sleep(wait);
          continue;
        }
      }
      throw new Error(`LLM request failed (${res.status}): ${detail.slice(0, 300)}`);
    }

    const content: string = (await res.json()).choices?.[0]?.message?.content ?? "";
    // Tolerate code fences or stray text around the object.
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");
    if (start === -1 || end < start) throw new Error("LLM reply was not JSON");
    return JSON.parse(content.slice(start, end + 1));
  }
}
