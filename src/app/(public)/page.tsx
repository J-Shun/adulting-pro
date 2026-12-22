import {
  BellIcon,
  LifeBuoyIcon,
  ListChecksIcon,
  MessageCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { useId } from "react";

import { VisitorSiteHeader } from "@/components/app-shell/site-header";
import { Button } from "@/components/ui/button";
import { DataUseSummary } from "@/features/auth/data-use-summary";
import { GoogleSignInButton } from "@/features/auth/google-sign-in-button";

// Say only what works today: no offline reading, no Vault, no email.
const FEATURES = [
  {
    title: "提醒",
    icon: BellIcon,
    text: "一次性或固定週期的事都能記，即將到期、逾期都一眼看得出來；標記完成後，自動算好下一次的日期。",
  },
  {
    title: "Starter Pack",
    icon: ListChecksIcon,
    text: "回答租屋、汽車、機車、寵物四個問題，從 16 個台灣常見項目勾選需要的，一次建好。",
  },
  {
    title: "LINE 每日摘要",
    icon: MessageCircleIcon,
    text: "連結 LINE 官方帳號後，有事要處理的那天早上 8 點到 9 點之間收到一則摘要；沒事就不打擾。",
  },
  {
    title: "緊急手冊",
    icon: LifeBuoyIcon,
    text: "發生交通事故、證件遺失時，照官方順序一步步處理，附來源與查證日期，不用登入也能看。",
  },
] as const;

// The hero's picture: what the dashboard's date stickers look like, on
// things that come round once in a long while. A drawing, not data: the
// dates are fixed (2026) so the page stays static.
const SAMPLE_STICKERS = [
  {
    date: "5/31",
    weekday: "（日）",
    title: "綜合所得稅申報",
    tone: "bg-status-due-soon-surface text-status-due-soon",
  },
  {
    date: "3/15",
    weekday: "（日）",
    title: "淨水器濾心更換",
    tone: "bg-status-normal-surface text-status-normal",
  },
  {
    date: "8/3",
    weekday: "（一）",
    title: "機車定期保養",
    tone: "bg-status-overdue-surface text-status-overdue",
  },
] as const;

// Static: it reads no cookie. Signed-in visitors never get here, because
// proxy sends them to /dashboard first (US-01-AC7).
export default function Home() {
  const featuresHeading = useId();

  return (
    <>
      <VisitorSiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-14 px-6 py-12 md:py-16">
        <section className="grid items-center gap-10 md:grid-cols-[minmax(0,1fr)_15rem]">
          <div className="flex flex-col gap-6">
            <h1 className="text-5xl leading-tight">超越初級大人</h1>
            <p className="text-lg leading-relaxed">
              報稅、換證件、繳保費、保養設備：重要但不常碰到的事，交給這裡記住。完成一次，下一次自動排好。
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <GoogleSignInButton />
              {/* No sign-in needed in an emergency (UI spec 2.1). */}
              <Button asChild size="lg" variant="outline">
                <Link href="/emergency">直接查看緊急手冊</Link>
              </Button>
            </div>
            <DataUseSummary />
          </div>
          <StickerStack />
        </section>

        <section
          aria-labelledby={featuresHeading}
          className="flex flex-col gap-4"
        >
          <h2 id={featuresHeading} className="text-2xl">
            可以幫你做什麼
          </h2>
          <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {FEATURES.map(({ title, text, icon: Icon }) => (
              <li key={title} className="flex gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Icon aria-hidden className="size-5" />
                </span>
                <p className="leading-relaxed">
                  <strong className="block font-semibold">{title}</strong>
                  {text}
                </p>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            這不是醫療、法律或稅務服務，提醒週期僅供參考。
          </p>
        </section>
      </main>
    </>
  );
}

/** The hero's picture (SAMPLE_STICKERS); hidden from screen readers. */
function StickerStack() {
  return (
    <div aria-hidden className="flex flex-col gap-3">
      {SAMPLE_STICKERS.map(({ date, weekday, title, tone }, index) => (
        <div
          key={title}
          className={
            index === 1
              ? "flex rounded-xl border bg-card md:ml-6"
              : "flex rounded-xl border bg-card md:mr-6"
          }
        >
          <div
            className={`relative flex w-18 shrink-0 flex-col items-center justify-center rounded-l-[calc(var(--radius-xl)-1px)] py-2 font-heading before:absolute before:-top-[9px] before:-right-[9px] before:size-4 before:rounded-full before:bg-background after:absolute after:-right-[9px] after:-bottom-[9px] after:size-4 after:rounded-full after:bg-background ${tone}`}
          >
            <span className="text-xl leading-none">{date}</span>
            <span className="text-xs">{weekday}</span>
          </div>
          <p className="flex min-w-0 items-center border-l-2 border-dashed px-4 py-3 text-sm font-semibold">
            {title}
          </p>
        </div>
      ))}
    </div>
  );
}
