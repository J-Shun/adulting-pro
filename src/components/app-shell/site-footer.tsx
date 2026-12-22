import Link from "next/link";

// UI spec 3.3. Pages that are not finished yet are left out.
const LINKS = [
  { href: "/about", label: "產品用途與資料使用原則" },
  { href: "/emergency", label: "緊急手冊" },
] as const;

/** At the end of every page, signed in or not (UI spec 3.3). */
export function SiteFooter() {
  return (
    <footer className="border-t">
      <nav
        aria-label="頁尾"
        className="mx-auto w-full max-w-3xl px-4 py-4 md:px-6"
      >
        <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          {LINKS.map(({ href, label }) => (
            <li key={href}>
              <Link
                href={href}
                className="rounded-sm underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring"
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </footer>
  );
}
