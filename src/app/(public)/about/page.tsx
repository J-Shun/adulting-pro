import {
  BellIcon,
  ChartNoAxesColumnIcon,
  KeyRoundIcon,
  MailXIcon,
  MessageCircleIcon,
  StethoscopeIcon,
  Trash2Icon,
} from "lucide-react";
import type { Metadata } from "next";

import { SiteHeader } from "@/components/app-shell/site-header";

import { IconItem, Section } from "./parts";
import { StoredData } from "./stored-data";

export const metadata: Metadata = {
  title: "產品用途與資料使用原則",
};

// What most people come here to find out. The sections below have the rest.
const HIGHLIGHTS = [
  {
    title: "沒有廣告和流量分析",
    icon: ChartNoAxesColumnIcon,
    text: "我們不放廣告，也不使用流量分析工具。",
  },
  {
    title: "讀不到你的信件",
    icon: MailXIcon,
    text: "登入只取得 Google 的基本資料，不能讀取你的信件、聯絡人或行事曆。",
  },
  {
    title: "LINE 每天最多一則",
    icon: MessageCircleIcon,
    text: "有事要提醒的那天早上才推送，沒事就不打擾。",
  },
  {
    title: "隨時可以刪除帳號",
    icon: Trash2Icon,
    text: "你的提醒、完成紀錄和 LINE 連結會一起刪除，無法復原。",
  },
] as const;

// What this page says has to be true today (PRD 11.1). Change it together
// with what is stored. A feature described before it works needs a
// "開發中" mark next to its heading, removed in the PR that finishes it.
export default function AboutPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-4 py-8 leading-relaxed md:px-6 md:py-12">
        <h1 className="text-4xl">產品用途與資料使用原則</h1>

        <Section title="先看重點">
          <ul className="grid gap-3 sm:grid-cols-2">
            {HIGHLIGHTS.map(({ title, icon: Icon, text }) => (
              <li key={title} className="rounded-xl border bg-card p-4">
                <p className="flex items-center gap-2 font-semibold">
                  <Icon aria-hidden className="size-5 shrink-0 text-primary" />
                  {title}
                </p>
                <p className="mt-1 text-muted-foreground">{text}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="這是什麼">
          <p>超越初級大人幫住在台灣的成年人，記住重要但容易忘記的生活責任。</p>
          <ul className="flex flex-col gap-4">
            <IconItem icon={BellIcon}>
              <strong className="block font-semibold">提醒</strong>
              報稅、繳費、換證件、保養設備，完成後自動排好下一次。
            </IconItem>
            <IconItem icon={MessageCircleIcon}>
              <strong className="block font-semibold">每日摘要</strong>
              把當天該處理的事推送到你的 LINE。
            </IconItem>
          </ul>
        </Section>

        <Section title="這不是什麼">
          <ul className="flex flex-col gap-4">
            <IconItem icon={StethoscopeIcon}>
              <strong className="block font-semibold">
                不是醫療、法律或稅務服務
              </strong>
              提醒的週期只是參考，請以醫師、官方公告、契約或製造商的說明為準。
            </IconItem>
            <IconItem icon={KeyRoundIcon}>
              <strong className="block font-semibold">不是密碼管理器</strong>
              請不要在任何欄位填入密碼、證件號碼或信用卡號。
            </IconItem>
          </ul>
        </Section>

        <Section title="我們保存哪些資料">
          <StoredData />
        </Section>

        <Section title="資料放在哪裡">
          <p>
            你的資料存放在伺服器的資料庫。在你的裝置上，提醒等個人資料只在網頁開著時暫存在瀏覽器的記憶體，關掉分頁就會消失。
          </p>
          <p>裝置上會留下登入用的 cookie，登出時會一併清除。</p>
        </Section>

        <Section title="怎麼推送給你">
          <p>
            摘要由我們的 LINE 官方帳號推送到你連結的 LINE，不寄
            Email。每天最多一則，在台灣時間早上 8 點到 9
            點之間送出；當天沒有需要提醒的事就不推送。訊息裡只有提醒的名稱、到期日、狀態和回到網站的連結，不含備註；通知只顯示件數與日期，不顯示提醒的名稱。
          </p>
          <p>
            送不出去時，會在台灣時間 11 點到 12
            點之間再試一次；仍然失敗就不再補送，改在你登入後於網站上方顯示提示，請直接在網站上查看需處理的項目。
          </p>
          <p>
            你可以在編輯提醒時取消「列入每日摘要」，也可以在設定頁打開「暫停每日摘要」，暫停期間不會推送任何摘要；站內的提醒狀態照常顯示。
          </p>
          <p>
            送出的訊息會留在你的 LINE 聊天紀錄（含 LINE
            的聊天備份），本站無法收回或刪除，刪除帳號後也會留著；訊息內容由
            LINE（LY Corporation）處理，包括提醒的名稱與到期日。
          </p>
        </Section>

        <Section title="連結 LINE">
          <p>
            LINE 只用來接收每日摘要，不能用來登入。在設定頁按「連結 LINE」，在
            LINE 同意後就完成連結；LINE
            只提供你的使用者識別碼，不提供暱稱、大頭照或 Email。
          </p>
          <p>
            第一次同意後的畫面會邀請你加入官方帳號為好友。沒有加入或封鎖官方帳號時，就收不到每日摘要。
          </p>
          <p>你可以隨時在設定頁解除連結，也可以在 LINE 封鎖官方帳號。</p>
        </Section>

        <Section title="如何刪除帳號">
          <p>
            在設定頁按「刪除帳號」並確認後，在 5 分鐘內重新以 Google
            登入同一個帳號，就會刪除你的帳號、所有提醒、完成紀錄、每日摘要與寄送紀錄、LINE
            連結，以及登入資料，無法復原。超過 5
            分鐘或沒有完成登入，帳號就不會刪除。
          </p>
          <p>
            已送到 LINE
            的摘要不會因此消失。刪除帳號也不會讓你退出官方帳號好友，你可以自行在
            LINE 封鎖或刪除。
          </p>
        </Section>
      </main>
    </>
  );
}
