// Opens the phone's share sheet (Viber, WhatsApp, ...) when available, otherwise copies to the clipboard.
export async function shareOrCopy(text: string, url?: string): Promise<"shared" | "copied" | "failed"> {
  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share(url ? { text, url } : { text });
      return "shared";
    } catch (err) {
      // The user closed the share sheet; nothing to do.
      if (err instanceof DOMException && err.name === "AbortError") return "failed";
    }
  }
  try {
    await navigator.clipboard.writeText(url && !text.includes(url) ? `${text}\n${url}` : text);
    return "copied";
  } catch {
    return "failed";
  }
}
