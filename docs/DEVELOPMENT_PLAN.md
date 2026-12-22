# Development Plan｜Adulting Pro

- **開發者**：1 人，前端約 3 年經驗（React、TypeScript、Vitest），中斷約 1 年，後端視為新手
- **時程**：6 週（每週約 20～25 小時）
- **雙重目標**：完成可上線的 MVP，同時累積「資深前端／偏前端全端」的作品集亮點

## 1. 技術選型

| 層級 | 選擇 | 選它的理由 |
| :--- | :--- | :--- |
| 全端框架 | **Next.js（App Router）＋TypeScript** | 台灣前端職缺最常見；前後端同一個 repo，部署與驗證的複雜度比另架 Express／NestJS 低一半 |
| API | **Route Handlers（`/api/**`）寫 REST API** | 刻意不全用 Server Actions，練習明確的 API 設計（路由、狀態碼、錯誤格式、ownership 驗證） |
| 資料庫 | **PostgreSQL（Neon 免費方案，AWS 新加坡）** | 交易、唯一鍵、FK cascade 都是本專案的核心規則；Neon 閒置不會暫停專案（Supabase 免費方案閒置 1 週會暫停），函式與資料庫同在新加坡 |
| ORM | **Drizzle ORM＋drizzle-kit migration** | 寫法接近 SQL，能真正學到 schema 與 migration；型別推導完整 |
| 登入 | **Better Auth（Google provider）** | Auth.js 已併入 Better Auth，新專案直接採用；session 存 DB，方便刪帳號時一併清除 |
| 驗證 | **Zod** | 前後端共用 schema（表單驗證＝API 驗證） |
| 伺服器狀態 | **TanStack Query** | 樂觀更新（標記完成）、失敗回滾、快取失效；面試常問 |
| 表單 | **React Hook Form＋Zod resolver** | 共用抽屜表單、逐項設定時的連續編輯 |
| UI | **Tailwind CSS＋shadcn/ui（Radix）** | Drawer／Dialog 的焦點管理與鍵盤操作有可靠基礎 |
| 日期 | **自寫日曆日模組（`YYYY-MM-DD` 字串）＋`date-fns`／`@date-fns/tz` 輔助** | 日期引擎是作品集亮點，核心邏輯自己寫、自己測 |
| 通知 | **LINE Messaging API（官方帳號推送）＋LINE Login（只用來連結）** | 2026-12-17 由 Resend＋React Email 改為 LINE：寄信需要自己的網域，本專案不購買；台灣使用者幾乎都有 LINE。不裝 SDK，以 `fetch` 呼叫 |
| 排程 | **Vercel Cron（Hobby）** | 每日 1 次、誤差最多 59 分鐘，符合「下午前收到」的要求 |
| 測試 | **Vitest＋Testing Library＋MSW**、**fast-check**（property-based）、**Playwright** | 單元／元件／E2E 三層 |
| 本機環境 | **Docker Compose 跑 Postgres** | 重新熟悉 Docker，但不在正式部署使用 |
| CI | **GitHub Actions**：lint、typecheck、unit、E2E（PR 時） | |
| 部署 | **Vercel（函式區域 `sin1`）** | 只建置 `main`，不建置 Preview；步驟見 `DEPLOYMENT.md` |

## 2. 架構概覽

```
Browser（React + TanStack Query；個人資料只暫存在瀏覽器記憶體，不落地）
  ▼
Next.js on Vercel
  ├─ App Router 頁面（/、/auth、/about、/emergency、/dashboard、/settings；歡迎視窗、使用模板與 Starter Pack 為儀表板上的 modal）
  ├─ Route Handlers /api/**（Zod 驗證 → ownership 檢查 → Drizzle）
  ├─ /api/cron/digest（00:00 UTC）、/api/cron/digest-retry（03:00 UTC），以 CRON_SECRET 保護
  ├─ /api/line/link、/api/line/callback（LINE Login 連結）、/api/line/webhook（好友狀態，驗證簽章）
  └─ lib/date（純函式：computeStatus、nextDueAfterCompletion、evaluateNode）← 前後端共用
  ▼
PostgreSQL（Neon，新加坡）           LINE Platform（推送、LINE Login、webhook）
```

### 目錄結構（建議）

```
src/
  app/                 頁面與 Route Handlers
  features/            reminders、templates、emergency、settings（各自的元件、hooks、API client）
  lib/date/            日期引擎（純函式＋測試）
  lib/digest/          節點判定、Flex 卡片組裝、推送與重試
  lib/line/            LINE API（推送、profile、LINE Login、webhook 簽章）
  db/                  Drizzle schema、migrations、seed
  content/
    emergency/*.md     手冊（frontmatter：version、region、sources、verified_at、order）
    templates/*.json   模板（預填欄位、依據、來源、查證日期）
    packs/*.json       模板包（題目、出現條件、預設勾選；MVP 只有 starter）
e2e/                   Playwright
```

## 3. 資料模型

> Better Auth 會自動產生 `user`、`session`、`account`、`verification` 四張表；以下為在 `user` 上擴充的欄位與業務表。所有業務表皆以 `user_id` FK `ON DELETE CASCADE`。
>
> `account` 表不保存 Google 的 token：`src/lib/auth-tokens.ts` 提供給 account create／update hook 使用，在寫入前把 `access_token`、`refresh_token`、`id_token` 和兩個到期時間設為 null（app 不呼叫 Google API；`encryptOAuthTokens` 不會加密 `id_token`）。既有資料列由 migration `0007_clear_oauth_tokens` 清除。LINE Login 不經過 Better Auth（不是登入方式），token 只在 `/api/line/callback` 的記憶體中使用，驗證完即丟棄。

**user（擴充欄位）**
- `welcome_seen_at` timestamp，可空（空值代表尚未看過歡迎視窗；視窗一出現就寫入）
- `digest_paused` bool，預設 false（2026-12-17 由 `email_paused` 改名）
- `status` enum `active | deleting`

**maintenance_items**
- `id`、`user_id`
- `title`、`category`、`note`
- `kind` enum `one_time | recurring`
- `recurrence_mode` enum `fixed_due_date | completion_based`，可空
- `interval_value` int、`interval_unit` enum `day | week | month | year`，可空（週期項目為空時狀態為待設定）
- `next_due_date` date，可空（空值即待設定）
- `anchor_day` smallint、`anchor_month` smallint，可空
- `lead_days` int，NOT NULL，預設 7（每個提醒都存自己的提前天數，沒有全域預設值）
- `digest_enabled` bool（列入每日摘要；2026-12-17 由 `email_enabled` 改名）
- `lifecycle` enum `active | completed | disabled`
- `created_at`、`updated_at`

**maintenance_logs**
- `id`、`item_id`（FK cascade）、`user_id`
- `completed_on` date
- `due_before` date、`due_after` date（供復原使用）
- `created_at`

**digests**
- `id`、`user_id`
- `digest_date` date
- `status` enum `pending | accepted | failed | skipped`（`skipped`：推送當下今日區塊的節點都已過時，或使用者已暫停每日摘要、解除 LINE 連結或封鎖官方帳號，不推送；節點紀錄保留）
- `retry_key` uuid（建立時產生，推送時作為 `X-Line-Retry-Key`）
- `attempts` int、`provider_message_id`（LINE 回傳的訊息 id）、`last_error`
- UNIQUE `(user_id, digest_date)`

**line_links**
- `user_id`（PRIMARY KEY，FK cascade）
- `line_user_id` text，UNIQUE（一個 LINE 帳號只能連結一個本站帳號）
- `is_friend` bool、`friend_status_at` timestamp（最後一次好友狀態的時間，較舊的 webhook 事件不覆蓋）
- `linked_at` timestamp
- 不存 LINE 的 token、暱稱、大頭照或 email

**digest_nodes**
- `id`、`digest_id`、`item_id`（FK cascade）
- `due_date` date
- `node` enum `lead | due | overdue_1 | overdue_8`
- UNIQUE `(item_id, due_date, node)`

**starter_pack_batches**
- `user_id`、`id`（client 產生的 idempotency key）；PRIMARY KEY `(user_id, id)`
- `request_hash`（勾選內容的雜湊，用來辨認重送時內容是否相同；不記錄模板 id）
- `created_item_ids` uuid[]
- `created_at`

> 狀態（6 種）不存 DB，由 `computeStatus(item, todayTaipei)` 計算，`N` 即該項的 `lead_days`。查詢「需處理」時以 `next_due_date <= today + lead_days` 範圍查詢。

## 4. 關鍵實作重點

1. **日期引擎（`lib/date`）**：
   - `todayInTaipei(now?)`、`addPeriod(date, value, unit, anchorDay?)`、`nextDueAfterCompletion(item, completedOn)`（搭配 `canComplete(item)`）、`computeStatus(item, today)`、`evaluateNode(item, today)`（同一天最多踩中一個節點，回傳該節點或 `null`）。
   - 全部是純函式，100% 單元測試。
   - fast-check 驗證不變量，例如「基準日 31 的月週期，結果必為該月最後一天或 31 日」。
2. **完成與復原**：使用 Drizzle transaction，同時寫入 log 並更新 item；復原時刪除最新一筆 log 並還原 `due_before`。前端以 TanStack Query 做樂觀更新，失敗時回滾。
3. **摘要排程**：
   - 每次執行先 upsert `digests`（唯一鍵保證冪等），再 insert `digest_nodes`（`ON CONFLICT DO NOTHING`），只有新插入的節點才進摘要。
   - 只為未暫停每日摘要、已連結 LINE（`line_links` 有資料）且 `is_friend = true` 的使用者建立摘要。
   - 推送前再次檢查 `user.status`、`digest_paused` 與 LINE 連結、好友狀態；已暫停、解除連結或封鎖時標記 `skipped`。
   - 每份摘要建立時產生 `retry_key`（uuid），每次 `POST /v2/bot/message/push` 都以 `X-Line-Retry-Key` 帶上（LINE 保留 24 小時）。回 409（這把 key 已被接受）時視為已送出，`provider_message_id` 取回應中的訊息 id（回應沒有附上時為 null）。
   - 摘要內容在推送當下組成（`lib/digest/flex.ts` 組成一張 Flex 卡片與 `altText`），不把內容存進 DB。推送前拿掉過時的節點：項目不是 `active`、`next_due_date` ≠ 節點的 `due_date`，或已不列入每日摘要。全部拿掉時標記 `skipped`。同一次排程內的嘗試內容相同；早上逾時但 LINE 已收到、且使用者在補送前改了項目時，補送可能多出一則（PRD §7.5 接受此風險）。
   - 單次執行內每份最多嘗試 3 次（短暫退避，每次請求 10 秒逾時）。只重試短暫錯誤：5xx、逾時、網路錯誤、流量限制的 429。429「You have reached your monthly limit.」不重試，同一次執行不再開始推送其他摘要（已在推送中的照常結束）。
   - 時間預算：兩個排程路由都 `export const maxDuration = 300`（Hobby 開啟 Fluid compute 時的預設與上限），並把截止時間傳給 `runDigest` / `runDigestRetry`。依建立順序最多同時推送 `SEND_CONCURRENCY`（5）份；剩下的時間少於 `SEND_RESERVE_MS`（60 秒，大於一份最差的約 32 秒）時不再開始推送，但仍照常判定 `skipped` 與刪除中的帳號。主排程沒輪到的維持 `pending`，補送排程沒輪到的標記 `failed`（`last_error` 註明時間不夠）。回應多一個 `outOfTime` 計數。LINE 一直逾時時，一次執行約可處理 40 位使用者，超過輕用量方案約 25 人的上限。
   - 環境變數：`LINE_MESSAGING_ACCESS_TOKEN`、`APP_URL`（「打開儀表板」按鈕的網址）。任一未設定時不推送，摘要維持 `pending`（補送排程也一樣，不標記 `failed`）。
   - 補送排程 `/api/cron/digest-retry`（`03:00 UTC`）只推送當日仍為 `pending` 的摘要，不寫入新節點（錯過的節點不補送），規則與主排程相同；仍失敗即標記 `failed`。狀態只在仍為 `pending` 時更新，兩個排程重疊時不會互相覆蓋。
   - 站內寄送失敗提示：`GET /api/me/digest-alert` 只看**今天**的摘要是否為 `failed`，只回傳日期（不含 `last_error`）。提示放在 `(app)` layout，可關閉（只存在記憶體，重新整理後再出現）；「查看需處理項目」透過記憶體中的篩選請求把儀表板切到「需處理」，不寫進網址。
   - 不使用 LINE 的 SDK：只用到推送、profile、LINE Login 的 token 與 verify 端點，以及 webhook 簽章（`node:crypto` 的 HMAC-SHA256＋`timingSafeEqual`），`lib/line/` 以 `fetch` 實作，型別只寫用到的部分。
4. **連結 LINE（`lib/line`、`/api/line/*`）**：
   - `GET /api/line/link`（需登入）：產生 `state`、`nonce`、PKCE `code_verifier`，存在 10 分鐘的 httpOnly cookie，導向 `https://access.line.me/oauth2/v2.1/authorize`（`scope=openid`、`bot_prompt=aggressive`、`code_challenge_method=S256`）。不加 `prompt=consent`：解除後重新連結的人會跳過同意與加好友畫面，不是好友時由設定頁的加好友按鈕補上。
   - `GET /api/line/callback`：確認 session 與 `state` → 以 code 換 token → 呼叫 `/oauth2/v2.1/verify` 驗證 ID token（核對 `client_id` 與 `nonce`）取得 `sub` → 以 Messaging API profile 查詢好友狀態（404 即 false）→ 寫入 `line_links`（`line_user_id` 已屬於其他使用者時拒絕；自己原本連結的 LINE 會被取代）→ 丟棄所有 token → 導回 `/settings?line=<結果代碼>`（`linked`、`cancelled`、`expired`、`failed`、`taken`、`unavailable`）。未登入時導向 `/auth`。任何一步失敗都不寫入。對 LINE 的請求 10 秒逾時，並一律讀完回應內容：Next.js 會保留 GET 回應的副本，只取消其中一份會一直等待。
   - `POST /api/line/webhook`：以 Messaging API channel secret 驗證 `X-Line-Signature`（原始 body），不符回 401。只處理 `follow`／`unfollow`：依 `source.userId` 找 `line_links`，事件 `timestamp` 比 `friend_status_at` 新才更新；找不到就忽略。永遠快速回 200。
   - `DELETE /api/me/line`：刪除自己的 `line_links`。設定 API 回傳 `line`（`status` 為 `unlinked`／`linked`／`not_friend`，與台灣時間的 `linkedOn`）和 `addFriendUrl`，不回傳 LINE 識別碼。
   - 環境變數：`LINE_LOGIN_CHANNEL_ID`、`LINE_LOGIN_CHANNEL_SECRET`、`LINE_MESSAGING_CHANNEL_SECRET`、`LINE_MESSAGING_ACCESS_TOKEN`、`LINE_OA_BASIC_ID`（加入好友連結）。
5. **緊急手冊**：`src/content/emergency/*.md` 在 build 時解析成完全靜態的頁面（`ensureStatic`），每個人拿到同一份 HTML。不使用 Service Worker，也不提供離線瀏覽（2026-12-15 移出 MVP，見 PRD §10）。
6. **帳號刪除**：
   - 按「確認刪除」時 `POST /api/me/deletion-intent` 在 `verification` 表寫一筆刪除意圖（`account-deletion:{user_id}`，5 分鐘後過期），存在伺服器而不是瀏覽器。接著以 Google 重新登入（`loginHint` 預選原帳號），回到 `/settings/delete-account`。
   - `DELETE /api/me`：意圖未過期，且目前 session 在意圖之後建立（真的重新登入過）才繼續；換成另一個 Google 帳號時，該帳號沒有意圖，回 403。
   - `status = deleting`（單獨 commit，讓進行中的排程在寄送前看到）→ 單一交易刪除意圖與 `user`（cascade）。交易失敗時改回 `active`；萬一停在 `deleting`，再刪一次即可完成。
   - 以 Better Auth sign-out 讓 session cookie 過期；前端 `endSession`（`queryClient.clear()` 後整頁載入）導回首頁。

## 5. 六週計畫

| 週 | 交付內容 | 學習重點 |
| :-: | :--- | :--- |
| 1 | 專案骨架、CI、Docker Postgres、Drizzle schema＋migration、Better Auth Google 登入、**日期引擎＋完整測試** | 重新熟悉 TS／Vitest；第一次寫 schema 與 migration |
| 2 | 提醒 API（CRUD、完成、復原、停用、重新啟用、刪除）＋儀表板清單（依狀態分組、搜尋與篩選）與抽屜表單 | REST 設計、交易、ownership 驗證、TanStack Query 樂觀更新 |
| 3 | 歡迎視窗、使用模板（模板包＋單一模板）、Starter Pack（modal 內 4 題引導、勾選確認、批次建立防連點）、建立結果提示與逐項設定 | idempotency、內容驅動 UI |
| 4 | 每日摘要排程、React Email 模板、寄送紀錄、通知設定頁、站內失敗提示 | 冪等排程、外部服務整合、cron 安全 |
| 5 | 緊急手冊（Markdown 內容、步驟卡片、官方來源對照）。原訂的 PWA 離線與 Life Vault 已於 2026-12-15 移出 MVP（見 PRD §9、§10） | 內容驅動的靜態頁面、Cache Components |
| 6 | 帳號刪除、a11y 檢查（axe＋鍵盤巡覽）、Playwright E2E、部署、**每日摘要改用 LINE**（連結、webhook、推送，移除 Email）、README 展示（截圖、架構圖、排程時序圖） | 收尾與文件、OAuth 與 webhook 簽章 |

**緩衝原則**：時程落後時，先縮減 Starter Pack 保養類模板，手冊維持現有篇數。日期引擎、摘要排程、帳號刪除不砍。

## 6. 測試策略

- **對應原則**：USER_STORIES.md 的每條驗收條件（`US-xx-ACn`）對應一個測試，測試名稱標上編號；新增驗收條件就新增測試。
- **單元**：日期引擎、節點判定、Flex 卡片與 `altText` 組裝、LINE 錯誤分類、webhook 簽章驗證。涵蓋月底、閏年、基準日、狀態邊界（`d = 0`、`d = N`）、跨時區的「今天」。
- **元件**：抽屜表單（焦點進出、`Esc` 關閉）、狀態徽章（文字＋圖示）、完成預覽。
- **無障礙**：
  - 元件測試：每個頁面、抽屜、面板、選單與對話框在開啟狀態下跑 `expectNoSeriousA11yIssues`（axe，無 critical／serious）；焦點移入、`Esc` 關閉與焦點返回各有測試。
  - 色彩對比：jsdom 沒有版面配置，axe 量不到。`src/app/theme-contrast.test.ts` 讀取 `globals.css` 的色票，檢查 UI 用到的組合（文字 4.5:1、Focus Ring 3:1）。實際畫面在 E2E 以 `@axe-core/playwright` 檢查：`e2e/a11y.spec.ts` 在桌面與手機尺寸，對每個頁面、抽屜、面板、選單與對話框（含 hover 狀態）跑 axe，開啟 `color-contrast` 與 `target-size`（axe 4.14 預設關閉），無 critical／serious。停用的元件依 WCAG 不檢查對比。
  - 只能手動確認：螢幕閱讀器朗讀（Toast、狀態徽章、開關、抽屜標題）、手機的 Bottom Sheet 與點擊範圍、Focus Ring 在各底色上是否清楚、Tab 順序是否與畫面順序一致。
- **API 整合**：以測試用 Postgres 驗證 ownership、交易、唯一鍵與冪等。
- **E2E（Playwright）**：登入（測試帳號 mock）→ Starter Pack 建立 → 標記完成並復原 → 未登入閱讀手冊 → 刪除帳號。
  - 對 production build（`next build`＋`next start`，port 3100）執行，Chromium 桌面與手機（Pixel 7）兩種尺寸；CI 只在 PR 時執行。
  - **登入**：App 沒有任何測試用登入方式。Playwright 攔下前往 `accounts.google.com` 的請求，在測試程序內以 Better Auth 的 `testUtils` 外掛建立使用者與 session、寫入 cookie，再導回 App 要求的 `callbackURL`；刪除帳號的重新驗證也走同一路徑。Google callback 本身由整合測試涵蓋。
  - **資料庫**：使用獨立的 `adulting_pro_e2e`（與整合測試的 `adulting_pro_test` 分開），每次執行前重建並 migrate；每個測試是不同的使用者，彼此不共用資料。
  - **連結 LINE**：LINE 的兩個網址可由環境變數覆寫（只在 E2E 設定，預設為正式網址），都指向測試程序內的假 LINE 伺服器，不會連到 LINE。Playwright 看不到轉址後的請求，因此攔的是 `/api/line/link`：請求照常送到 App，只把回應中前往同意畫面的轉址，換成使用者回答後導回 callback 的網址；callback 在伺服器端呼叫的 token、verify 與 profile 端點由假伺服器回應。這不是登入方式，App 仍沒有任何測試用登入。
  - **每日摘要不在 E2E 測試**：測試伺服器的 `CRON_SECRET` 為空，排程路由拒絕所有請求，不會推送（連結需要的 `LINE_MESSAGING_ACCESS_TOKEN` 是假的值，且只會送到假 LINE）；冪等、重試與 LINE 回應的處理由整合測試（MSW 攔截 `fetch`）涵蓋。
  - 驗收條件已各自對應一個單元、元件或整合測試，E2E 測試名稱不標 `US-xx-ACn`，只在註解列出涵蓋的條件。

## 7. 作品集展示重點（README 要寫出來）

1. 日期引擎的設計與測試（含 property-based test）。
2. 冪等每日排程：唯一鍵設計、LINE retry key、重試與補送、時序圖；以及為什麼從 Email 改成 LINE。
3. 資料儲存邊界：為什麼個人資料只放在資料庫與瀏覽器記憶體；以及範圍取捨的紀錄（為什麼離線手冊與 Life Vault 移出 MVP）。
4. 無障礙：狀態不只靠顏色、抽屜焦點管理、axe 報告。
5. 隱私設計：資料最小化、帳號刪除流程。
