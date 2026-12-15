"use client";

import { BellIcon, SettingsIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Pages are added here as they are built (handbook, vault), in the order
// of UI spec 3.1: 提醒, 手冊, Vault, 設定.
const LINKS = [
  { href: "/dashboard", label: "提醒", icon: BellIcon },
  { href: "/settings", label: "設定", icon: SettingsIcon },
] as const;

/**
 * Main navigation: tabs fixed to the bottom on phones, a sidebar from `md`
 * up. One list restyled with CSS, so screen readers meet it only once.
 */
export function AppNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="主要導覽"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background md:sticky md:top-0 md:h-dvh md:w-56 md:shrink-0 md:border-t-0 md:border-r md:p-4"
    >
      <p className="hidden px-3 pb-4 font-semibold md:block">超越初級大人</p>
      <ul className="flex md:flex-col md:gap-1">
        {LINKS.map(({ href, label, icon: Icon }) => {
          const current = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className="flex flex-col items-center gap-1 px-3 py-2 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset aria-[current=page]:font-medium aria-[current=page]:text-foreground md:flex-row md:gap-2 md:rounded-lg md:text-sm md:aria-[current=page]:bg-muted"
              >
                <Icon aria-hidden className="size-5 md:size-4" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
