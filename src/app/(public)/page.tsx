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
    text: "一次性或固定週期的事都能記，即將到期、逾期都一眼看得出來；標記完成後，自動算好下一次的日期。",
  },
  {
    title: "Starter Pack",
    text: "回答租屋、汽車、機車、寵物四個問題，從 16 個台灣常見項目勾選需要的，一次建好。",
  },
  {
    title: "LINE 每日摘要",
    text: "連結 LINE 官方帳號後，有事要處理的那天早上 8 點到 9 點之間收到一則摘要；沒事就不打擾。",
  },
  {
    title: "緊急手冊",
    text: "發生交通事故、證件遺失時，照官方順序一步步處理，附來源與查證日期，不用登入也能看。",
  },
] as const;

// Static: it reads no cookie. Signed-in visitors never get here, because
// proxy sends them to /dashboard first (US-01-AC7).
export default function Home() {
  const featuresHeading = useId();

  return (
    <>
      <VisitorSiteHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-10 px-6 py-12 md:py-16">
        <section className="flex flex-col gap-6">
          <h1 className="text-3xl font-semibold tracking-tight">
            超越初級大人
          </h1>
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
        </section>

        <section
          aria-labelledby={featuresHeading}
          className="flex flex-col gap-4"
        >
          <h2 id={featuresHeading} className="text-xl font-semibold">
            可以幫你做什麼
          </h2>
          <ul className="flex flex-col gap-4">
            {FEATURES.map(({ title, text }) => (
              <li key={title} className="leading-relaxed">
                <strong className="font-semibold">{title}</strong>：{text}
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
