import Link from "next/link";

/**
 * The one sentence about data shown next to every sign-in button. The full
 * text lives on /about (US-21-AC3).
 */
export function DataUseSummary() {
  return (
    <p className="text-sm text-muted-foreground">
      我們用你的 Google 名稱與 Email 登入，不會公開。{" "}
      <Link href="/about" className="underline underline-offset-4">
        了解更多
      </Link>
    </p>
  );
}
