"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CalendarDays, ShoppingCart, User } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { Logo } from "@/components/Logo";

function useTabs() {
  const pathname = usePathname();
  const t = useT();
  return [
    { href: "/recipes", label: t.nav.recipes, Icon: BookOpen },
    { href: "/planner", label: t.nav.planner, Icon: CalendarDays },
    { href: "/shopping-list", label: t.nav.shopping, Icon: ShoppingCart },
    { href: "/profile", label: t.nav.profile, Icon: User },
  ].map((tab) => ({ ...tab, active: pathname.startsWith(tab.href) }));
}

// Phones: a tab bar along the bottom.
export function BottomNav() {
  const tabs = useTabs();
  const t = useT();
  return (
    <nav
      aria-label={t.nav.main}
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line-strong/70 bg-cream pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4 px-1.5 pb-2 pt-2">
        {tabs.map(({ href, label, Icon, active }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-col items-center gap-1 py-1 text-xs ${
                active ? "font-semibold text-ember" : "font-medium text-subtle hover:text-ink"
              }`}
            >
              {active && <span className="absolute -top-2 h-[3px] w-7 rounded-b bg-chef" />}
              <Icon className="h-6 w-6" strokeWidth={active ? 2 : 1.75} />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// Tablets and up: a side menu with the logo.
export function SideNav() {
  const tabs = useTabs();
  const t = useT();
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-7 border-r border-line-strong/70 px-4 py-7 md:flex">
      <Link href="/recipes" className="px-2.5">
        <Logo />
      </Link>
      <nav aria-label={t.nav.main}>
        <ul className="flex flex-col gap-0.5">
          {tabs.map(({ href, label, Icon, active }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] ${
                  active ? "bg-cream-200 font-semibold text-ember" : "font-medium text-ink-soft hover:bg-cream-200/60"
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2 : 1.75} />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}
