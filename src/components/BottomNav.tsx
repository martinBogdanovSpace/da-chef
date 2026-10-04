"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CalendarDays, ShoppingCart, User } from "lucide-react";
import { useT } from "@/lib/i18n/client";

export function BottomNav() {
  const pathname = usePathname();
  const t = useT();

  const tabs = [
    { href: "/recipes", label: t.nav.recipes, Icon: BookOpen },
    { href: "/planner", label: t.nav.planner, Icon: CalendarDays },
    { href: "/shopping-list", label: t.nav.shopping, Icon: ShoppingCart },
    { href: "/profile", label: t.nav.profile, Icon: User },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-10 bg-forest pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(21,44,31,0.18)]">
      <ul className="mx-auto flex max-w-lg justify-between px-2 py-1.5">
        {tabs.map(({ href, label, Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                className={`flex flex-col items-center gap-1 py-1.5 text-[11px] font-medium tracking-wide ${
                  active ? "text-cream" : "text-cream/60 hover:text-cream/85"
                }`}
              >
                <span
                  className={`flex h-8 w-14 items-center justify-center rounded-full transition ${
                    active ? "bg-cream/15" : ""
                  }`}
                >
                  <Icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.75} />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
