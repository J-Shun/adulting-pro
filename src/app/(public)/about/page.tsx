import type { Metadata } from "next";
import { useId, type ReactNode } from "react";

import { SiteHeader } from "@/components/app-shell/site-header";

export const metadata: Metadata = {
  title: "產品用途與資料使用原則",
};

// What this page says has to be true today (PRD 11.1). Change it together
// with what is stored, and remove an <InProgress /> in the PR that finishes
// the feature.
export default function AboutPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-4 py-8 leading-relaxed md:px-6 md:py-12">
        <div className="flex flex-col gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">
            產品用途與資料使用原則
          </h1>
          <p className="text-muted-foreground">
            標示「開發中」的功能目前還不能使用。
          </p>
        </div>

        <Section title="這是什麼">
          <p>超越初級大人幫住在台灣的成年人，記住重要但容易忘記的生活責任。</p>
          <ul className="flex list-disc flex-col gap-2 pl-5">
            <li>提醒：報稅、繳費、換證件、保養設備，完成後自動排好下一次。</li>
            <li>每日摘要信：把當天該處理的事寄到你的信箱。</li>
            <li>
              緊急手冊：交通事故、證件遺失、漏水停電時的處理順序，不用登入也能看。
              <InProgress />
            </li>
            <li>
              Life Vault：整理房東、保險客服、診所等聯絡資料。
              <InProgress />
            </li>
          </ul>
        </Section>

        <Section title="這不是什麼">
          <ul className="flex list-disc flex-col gap-2 pl-5">
            <li>
              不是醫療、法律或稅務服務。提醒的週期只是參考，請以醫師、官方公告、契約或製造商的說明為準。
            </li>
            <li>
              不是密碼管理器。請不要在任何欄位填入密碼、證件號碼或信用卡號。
            </li>
          </ul>
        </Section>

        <Section title="我們保存哪些資料">
          <dl className="flex flex-col gap-4">
            <Fact name="Google 帳號資料">
              名稱、Email、Google
              帳號識別碼和大頭照網址。前三項用來辨識你的帳號與寄送提醒信；大頭照目前沒有用到。
            </Fact>
            <Fact name="Google 登入憑證">
              登入時由 Google
              提供，只能讀取上面的基本資料，不能讀取你的信件、聯絡人或行事曆。登入完成後，目前沒有再用到。
            </Fact>
            <Fact name="登入紀錄">
              登入時間、IP 位址和瀏覽器資訊。IP 位址和瀏覽器資訊目前沒有用到。
            </Fact>
            <Fact name="你建立的內容">
              提醒的名稱、分類、日期、週期、提前天數、單項 Email
              開關、備註和完成紀錄，以及你的通知設定（暫停全部
              Email）。一次建立多個提醒時，另外留一筆不含內容的紀錄，避免重複建立。Starter
              Pack 的回答不會保存，只用來挑出建議的提醒。
            </Fact>
            <Fact name="寄信紀錄">
              每封摘要信的日期、寄送狀態、嘗試次數和錯誤訊息，以及信中列了哪些提醒的哪個提醒時間點，用來避免重複寄信。信要寄出前，如果裡面的提醒都已經完成或處理掉，或你暫停了全部信件，就不寄出，狀態記為「未寄出」；11
              點重試後仍寄不出去，記為「寄送失敗」。
            </Fact>
            <Fact name="歡迎視窗的顯示時間">
              第一次登入時歡迎視窗出現的時間，只用來讓它不再出現。
            </Fact>
          </dl>
          <p>我們不放廣告，也不使用流量分析工具。</p>
        </Section>

        <Section title="資料放在哪裡">
          <p>
            你的資料存放在伺服器的資料庫。在你的裝置上，提醒等個人資料只在網頁開著時暫存在瀏覽器的記憶體，關掉分頁就會消失。
          </p>
          <p>裝置上會留下登入用的 cookie，登出時會一併清除。</p>
        </Section>

        <Section title="怎麼寄信給你">
          <p>
            每天最多一封，在台灣時間早上 8 點到 9
            點之間寄出；當天沒有需要提醒的事就不寄。信裡只有提醒的名稱、到期日、狀態和回到網站的連結，不含備註和
            Life Vault 的內容。
          </p>
          <p>
            信寄不出去時，會在台灣時間 11 點到 12
            點之間再試一次；仍然失敗就不再補寄，改在你登入後於網站上方顯示提示，請直接在網站上查看需處理的項目。
          </p>
          <p>
            信只會寄到你登入用的 Google 信箱。你可以在編輯提醒時關閉該項目的
            Email 通知。
          </p>
          <p>
            你也可以在設定頁「暫停全部
            Email」，暫停期間不會寄任何摘要信；站內的提醒狀態照常顯示。
          </p>
          <p>
            信件透過寄信服務 Resend 寄出，所以它會處理你的 Email
            和信件內容，包括提醒的名稱與到期日。為了避免同一封信寄出兩次，Resend
            也會收到一組不含內容的帳號識別碼。
          </p>
        </Section>

        <Section title="如何刪除帳號" inProgress>
          <p>
            在設定頁按「刪除帳號」，重新以 Google
            驗證後，就會刪除你的帳號、提醒、完成紀錄、Life Vault
            和寄信紀錄，無法復原。
          </p>
          <p>
            寄信服務商的寄送紀錄會依它的保留期限另外過期。你存在裝置上的緊急手冊是公開內容，會保留下來。
          </p>
        </Section>
      </main>
    </>
  );
}

function Section({
  title,
  inProgress = false,
  children,
}: {
  title: string;
  inProgress?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-xl font-semibold">
        {title}
        {inProgress && <InProgress />}
      </h2>
      {children}
    </section>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-medium">{name}</dt>
      <dd className="text-muted-foreground">{children}</dd>
    </div>
  );
}

/** Marks a feature that cannot be used yet. */
function InProgress() {
  return (
    <span className="ml-2 inline-block rounded-full border border-dashed px-2 align-middle text-xs font-normal whitespace-nowrap text-muted-foreground">
      開發中
    </span>
  );
}
