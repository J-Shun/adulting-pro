"use client";

import { BellIcon, LifeBuoyIcon, SettingsIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

// The signed-in pages, in the order of UI spec 3.1: 提醒, 手冊, 設定.
// `tab` is the shorter label of a phone tab;
// the link's accessible name stays `label`, which contains it.
const LINKS = [
  { href: "/dashboard", label: "提醒", tab: "提醒", icon: BellIcon },
  { href: "/emergency", label: "緊急手冊", tab: "手冊", icon: LifeBuoyIcon },
  { href: "/settings", label: "設定", tab: "設定", icon: SettingsIcon },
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
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card md:sticky md:top-0 md:h-dvh md:w-56 md:shrink-0 md:border-t-0 md:border-r md:bg-background md:px-4 md:py-7"
    >
      <p className="hidden px-3 pb-5 font-heading text-xl md:block">
        超越初級大人
      </p>
      <ul className="flex md:flex-col md:gap-1">
        {LINKS.map(({ href, label, tab, icon: Icon }) => {
          const current = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                aria-label={tab === label ? undefined : label}
                className="flex flex-col items-center gap-1 px-3 py-2 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset aria-[current=page]:font-semibold aria-[current=page]:text-primary md:h-10 md:flex-row md:gap-2.5 md:rounded-lg md:text-[0.9375rem] md:aria-[current=page]:bg-accent md:aria-[current=page]:text-accent-foreground"
              >
                <Icon aria-hidden className="size-5 md:size-4" />
                {tab === label ? (
                  label
                ) : (
                  <>
                    <span className="md:hidden">{tab}</span>
                    <span className="hidden md:inline">{label}</span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
