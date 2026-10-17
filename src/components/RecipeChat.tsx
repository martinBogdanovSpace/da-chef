"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookmarkPlus, BookOpen, ChefHat, ClipboardList, MessageCircle, Send, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { extractRecipe, visibleText } from "@/lib/recipeBlock";
import { createRecipe, type RecipeFormValues } from "@/app/(app)/recipes/actions";
import type { CategoryOption } from "@/lib/categories";
import type { ChatContext } from "@/lib/chatPrompt";

type Message = { role: "user" | "assistant"; content: string };

type Props = {
  context: ChatContext;
  categories: CategoryOption[];
  // Only in the recipe form: fills the form with a recipe from the chat.
  onUseRecipe?: (recipe: RecipeFormValues) => boolean;
  // In cookbook mode: recipes the answer mentions get a link.
  recipes?: { id: string; title: string }[];
};

export function RecipeChat({ context, categories, onUseRecipe, recipes = [] }: Props) {
  const t = useT();
  const copy =
    context.type === "recipe"
      ? t.chat.recipeMode
      : context.type === "library"
        ? t.chat.libraryMode
        : {
            open: t.chat.open,
            subtitle: t.chat.subtitle,
            intro: t.chat.intro,
            suggestions: t.chat.suggestions,
            prefill: t.chat.recipePrompt,
          };
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [savingIndex, setSavingIndex] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  function prefill(text: string) {
    setInput(text);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(text.length, text.length);
    });
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function send(text: string) {
    const question = text.trim();
    if (!question || streaming) return;

    const history: Message[] = [...messages, { role: "user", content: question }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setError(null);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // The model doesn't need its own machine-readable copies back; send only what the reader saw.
        body: JSON.stringify({
          messages: history.map((m) => (m.role === "assistant" ? { ...m, content: visibleText(m.content) } : m)),
          context,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? t.common.somethingWrong);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let reply = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        reply += decoder.decode(value, { stream: true });
        setMessages([...history, { role: "assistant", content: reply }]);
      }
      if (!reply) throw new Error(t.chat.noAnswer);
    } catch (err) {
      if (controller.signal.aborted) return;
      setMessages(history.slice(0, -1));
      setInput(question);
      setError(err instanceof Error ? err.message : t.common.somethingWrong);
    } finally {
      setStreaming(false);
    }
  }

  async function saveAsNew(recipe: RecipeFormValues, index: number) {
    setSavingIndex(index);
    setError(null);
    try {
      await createRecipe(recipe);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.somethingWrong);
      setSavingIndex(null);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`fixed right-4 z-30 flex items-center gap-2 rounded-full bg-ember py-3 pl-4 pr-5 text-sm font-semibold text-cream shadow-[0_6px_20px_rgba(160,48,26,0.3)] hover:bg-ember-dark md:right-8 ${
          // Above the recipe form's save bar; elsewhere above the tab bar.
          context.type === "draft" ? "bottom-32 md:bottom-28" : "bottom-24 md:bottom-8"
        }`}
      >
        <MessageCircle className="h-5 w-5" />
        {copy.open}
      </button>

      {open && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 sm:items-center">
          <div className="flex h-[85vh] w-full max-w-lg flex-col rounded-t-3xl bg-surface shadow-2xl sm:h-[70vh] sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-ember text-cream">
                  <ChefHat className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">{copy.open}</p>
                  <p className="text-xs text-subtle">{copy.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t.chat.close}
                className="rounded-lg p-1.5 text-subtle hover:bg-cream-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {messages.length === 0 && (
                <div className="space-y-2">
                  <p className="text-sm text-muted">{copy.intro}</p>
                  {copy.suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => send(s)}
                      className="block w-full rounded-xl border border-line bg-cream px-3 py-2 text-left text-sm text-ink-soft hover:border-chef-300 hover:bg-chef-50"
                    >
                      {s}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => prefill(copy.prefill)}
                    className="block w-full rounded-xl border border-dashed border-chef-300 bg-chef-50 px-3 py-2 text-left text-sm text-chef-dark hover:bg-chef-100"
                  >
                    {copy.prefill.trimEnd()} …
                  </button>
                </div>
              )}

              {messages.map((m, i) => {
                const isUser = m.role === "user";
                const finished = !(streaming && i === messages.length - 1);
                const text = isUser ? m.content : visibleText(m.content);
                const recipe = !isUser && finished ? extractRecipe(m.content, categories) : null;
                const lowerText = text.toLocaleLowerCase();
                const mentioned =
                  !isUser && finished && context.type === "library"
                    ? recipes.filter((r) => lowerText.includes(r.title.toLocaleLowerCase()))
                    : [];

                return (
                  <div key={i} className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
                    <div
                      className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                        isUser ? "rounded-br-md bg-ember text-cream" : "rounded-bl-md bg-cream-200 text-ink-soft"
                      }`}
                    >
                      {text || <span className="text-subtle">{t.chat.thinking}</span>}
                    </div>

                    {mentioned.length > 0 && (
                      <div className="mt-2 w-[85%]">
                        <p className="text-xs font-semibold uppercase tracking-wide text-subtle">{t.chat.mentioned}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {mentioned.map((r) => (
                            <Link
                              key={r.id}
                              href={`/recipes/${r.id}`}
                              className="flex items-center gap-1.5 rounded-full border border-ember-100 bg-ember-50 px-3 py-1.5 text-sm font-medium text-ember hover:bg-ember-100"
                            >
                              <BookOpen className="h-3.5 w-3.5" />
                              {r.title}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                    {recipe && (
                      <div className="mt-2 w-[85%] rounded-2xl border border-chef-200 bg-chef-50 p-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-chef-dark">
                          {t.chat.recipeReady}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-ink">{recipe.title}</p>
                        <p className="text-xs text-muted">
                          {t.recipes.counts(recipe.ingredients.length, recipe.steps.length)}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {onUseRecipe && (
                            <button
                              type="button"
                              onClick={() => {
                                if (onUseRecipe(recipe)) setOpen(false);
                              }}
                              className="flex items-center gap-1.5 rounded-xl bg-ember px-3 py-2 text-sm font-semibold text-cream hover:bg-ember-dark"
                            >
                              <ClipboardList className="h-4 w-4" />
                              {t.chat.fillForm}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={savingIndex !== null}
                            onClick={() => saveAsNew(recipe, i)}
                            className="flex items-center gap-1.5 rounded-xl border border-chef-300 bg-surface px-3 py-2 text-sm font-semibold text-chef-dark hover:bg-chef-100 disabled:opacity-60"
                          >
                            <BookmarkPlus className="h-4 w-4" />
                            {savingIndex === i ? t.chat.savingRecipe : t.chat.saveAsNew}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {error && <p className="text-sm font-medium text-red-600">{error}</p>}
              <div ref={bottomRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
              className="flex gap-2 border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t.chat.placeholder}
                maxLength={2000}
                className="min-w-0 flex-1 rounded-xl border border-line-strong bg-surface px-4 py-2.5 text-base text-ink placeholder:text-faint focus:border-ember focus:outline-none focus:ring-2 focus:ring-ember/15"
              />
              <button
                type="submit"
                disabled={streaming || !input.trim()}
                aria-label={t.chat.send}
                className="flex items-center justify-center rounded-xl bg-ember px-3.5 text-cream hover:bg-ember-dark disabled:opacity-50"
              >
                <Send className="h-5 w-5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
