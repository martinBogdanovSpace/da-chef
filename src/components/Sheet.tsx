"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { useT } from "@/lib/i18n/client";

type Props = {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  // Always full height instead of fitting the content, so a list that filters down doesn't
  // make the sheet jump in size.
  fixedHeight?: boolean;
};

// Bottom sheet on phones, centred dialog on wider screens. Closes on backdrop tap or Escape.
export function Sheet({ title, subtitle, onClose, children, fixedHeight = false }: Props) {
  const t = useT();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/45 sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`flex w-full max-w-lg flex-col rounded-t-[26px] bg-cream shadow-2xl sm:rounded-[26px] ${
          fixedHeight ? "h-[85dvh]" : "max-h-[85dvh]"
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 pb-3 pt-4">
          <div className="min-w-0">
            <p className="font-serif text-[22px] font-medium leading-snug text-ink">{title}</p>
            {subtitle && <p className="mt-0.5 text-sm text-subtle">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.planner.close}
            className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-subtle hover:bg-cream-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}
