# Deployment｜環境設定與上線檢查清單

本文件記錄每個環境需要的設定、正式環境的建置步驟，以及部署後要逐項確認的事。程式邏輯由自動化測試涵蓋；這裡列的是**只有部署後才能確認**的設定與整合。

服務：Vercel（Hobby）、Neon（Free，AWS 新加坡）、Better Auth（Google）、LINE（LINE Login＋Messaging API，連結與好友狀態）、Resend、Vercel Cron。每日摘要改由 LINE 推送的程式尚未上線，Resend 相關段落到時一併移除。選擇理由見 `DEVELOPMENT_PLAN.md` 第 1 節。

---

## 1. 環境總覽

| 環境 | 用途 | 資料庫 | 寄信 | 排程 |
| :--- | :--- | :--- | :--- | :--- |
| **本機開發** | `pnpm dev`，手動測試 | Docker Compose 的 `adulting_pro` | 不設定（摘要停在 `pending`）或用 `onboarding@resend.dev` 寄給自己 | 手動 `curl` 呼叫 `/api/cron/*` |
| **本機測試／CI** | `pnpm test`、`pnpm test:e2e` | `adulting_pro_test`、`adulting_pro_e2e`（每次執行重建） | 不寄信 | 測試直接呼叫 |
| **正式（Production）** | Vercel 上的正式網址 | Neon（新加坡） | Resend＋已驗證網域 | Vercel Cron（`vercel.json`） |

### 不建置 Preview

`vercel.json` 的 `ignoreCommand` 只讓 `VERCEL_ENV=production` 的部署進入 build；其他分支與 PR 的部署會被取消（狀態 `CANCELED`）。原因：

- Google OAuth 的 redirect URI 必須事先登記、完全相同、不能用萬用字元，而每個 Preview 的網址都不同，登入會失敗。
- 合併前的檢查由 CI 負責：Playwright 在每個 PR 上對 production build 跑登入、Starter Pack、完成與復原、手冊、刪除帳號與 axe。
- 不必替 Preview 準備資料庫，也不會有 Preview 連到正式資料庫或寄出真實信件的風險。

即使日後開啟 Preview，也不會寄出真實的摘要信：Vercel Cron 只在 Production 部署上執行，而 `RESEND_API_KEY`、`LINE_*`、`CRON_SECRET` 只設在 Production（沒有它們，寄信器不寄、`/api/cron/*` 一律回 401）。

## 2. 環境變數

`.env.example` 是本機的範本。沒有 `NEXT_PUBLIC_` 前綴的變數只在伺服器端使用，不會出現在瀏覽器。

正式環境的變數在 Vercel → Settings → Environment Variables 設定：**Environment 只勾 Production**，類型選 **Secret**（儲存後無法再讀出，只能覆寫）。

| 變數 | 本機開發（`.env.local`） | 正式 |
| :--- | :--- | :--- |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/adulting_pro` | Neon 的**連線池（pooled）**網址：主機名稱含 `-pooler`，保留 Neon 給的 `sslmode` 等參數 |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` 產生 | **另外產生一組**，不可與本機共用 |
| `BETTER_AUTH_URL` | `http://localhost:3000` | 正式網址，例如 `https://<網址>`（不加結尾 `/`） |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | 本機用的 OAuth client | 正式用的 OAuth client（與本機分開） |
| `RESEND_API_KEY` | 可留空（不寄信） | 只能寄信、只限寄件網域的 API key。**沒有自己的網域時不設定**（見 3.4） |
| `EMAIL_FROM` | `onboarding@resend.dev`（只能寄到自己的 Resend 帳號信箱） | 已驗證網域的寄件地址，例如 `超越初級大人 <digest@mail.<網域>>` |
| `APP_URL` | `http://localhost:3000` | 與 `BETTER_AUTH_URL` 相同的正式網址 |
| `LINE_LOGIN_CHANNEL_ID` / `LINE_LOGIN_CHANNEL_SECRET` | LINE Login channel → Basic settings | 同左（本機與正式共用同一個 channel，見 3.8） |
| `LINE_MESSAGING_CHANNEL_SECRET` | Messaging API channel → Basic settings | 同左。驗證 webhook 簽章 |
| `LINE_MESSAGING_ACCESS_TOKEN` | Messaging API channel → Messaging API → Channel access token (long-lived) | 同左。查詢好友狀態（之後也用於推送） |
| `LINE_OA_BASIC_ID` | 官方帳號的 Basic ID，含 `@` | 同左。「加入官方帳號好友」的連結 |
| `CRON_SECRET` | 任意字串，手動 `curl` 時使用 | `openssl rand -base64 32` 產生；Vercel Cron 會以 `Authorization: Bearer <CRON_SECRET>` 帶上 |

注意：

- `RESEND_API_KEY`、`EMAIL_FROM`、`APP_URL` 任一未設定時不寄信，摘要維持 `pending`，也不會出現站內失敗提示。
- `CRON_SECRET` 未設定時，所有 `/api/cron/*` 請求都回 401，排程不會執行。
- `LINE_LOGIN_*` 或 `LINE_MESSAGING_ACCESS_TOKEN` 未設定時，按「連結 LINE」會顯示「目前無法連結 LINE」。`LINE_MESSAGING_CHANNEL_SECRET` 未設定時，webhook 一律回 401。
- `LINE_AUTH_BASE_URL`、`LINE_API_BASE_URL` 只給 E2E 用，本機與 Vercel 都**不要設定**。
- 改完 Vercel 的環境變數後要**重新部署**才會生效（Deployments → 最新的 Production 部署 → Redeploy）。
- `openssl` 在 Windows 上可用 Git Bash 執行。

## 3. 正式環境建置步驟

依序進行。帳號註冊、網域、各平台的 secret 都由專案擁有者在各平台操作。

### 3.1 決定正式網址

| 情況 | 網站網址 | 每日摘要 |
| :--- | :--- | :--- |
| **有自己的網域** | 例如 `https://adulting.<網域>`（子網域，主網域可留給其他用途） | 用子網域寄信，例如 `digest@mail.<網域>` |
| **還沒有網域** | Vercel 給的 `https://<專案>.vercel.app` | **不寄信**：Resend 只能用自己擁有並驗證過的網域寄信。不要在正式環境用 `onboarding@resend.dev`：寄給其他使用者會被拒絕，他們會看到「提醒信沒有寄出」的站內提示 |

之後才買網域時，改 `BETTER_AUTH_URL`、`APP_URL`、Google OAuth 的網址，以及 LINE 的 Callback URL 與 Webhook URL（3.8），並重新部署；登入 cookie 跟著網域，所有人要重新登入一次。

### 3.2 資料庫（Neon）

1. 在 [neon.com](https://neon.com) 建立專案（直接在 Neon 建立，不經過 Vercel Marketplace 的整合，避免自動替 Preview 建資料庫分支）：
   - Region：**AWS Asia Pacific (Singapore)**，建立後無法更改。函式也在新加坡（`vercel.json` 的 `regions: ["sin1"]`）。
   - Postgres 版本：可選時選 18，與本機和 CI 相同。
2. 在 Dashboard → **Connect** 取得兩種連線網址：
   - **連線池（pooled）**：打開 Connection pooling，主機名稱含 `-pooler`。給 Vercel 的 `DATABASE_URL`。
   - **直連（direct）**：關掉 Connection pooling。**只在本機執行 migration 時使用**，不存進任何檔案、Vercel 或 GitHub。
3. 免費方案：1 GB 儲存、每月 100 CU-hours；閒置 5 分鐘自動休眠，下一次查詢通常幾百毫秒內恢復；不會因為閒置而暫停或刪除專案。

### 3.3 Migration（手動，在本機執行）

第一次部署前，以及之後**每次合併含有新 migration 的 PR 之前**執行。新的資料表結構要先存在，新程式上線後才不會找不到欄位。不使用 `drizzle-kit push`。

PowerShell：

```powershell
$env:DATABASE_URL="<Neon 直連網址>"; pnpm db:migrate
```

Git Bash：

```bash
DATABASE_URL="<Neon 直連網址>" pnpm db:migrate
```

- 指令列的 `DATABASE_URL` 優先於 `.env.local`（`drizzle.config.ts` 用 Next.js 的規則載入，不覆蓋已存在的變數）。
- 執行完**關掉這個終端機**，直連網址就不會留在環境變數裡。
- 用直連而非連線池：連線池是 PgBouncer 的 transaction mode，Neon 建議 schema migration 走直連。
- 第一次對空資料庫執行時，`0000`～`0009` 會依序全部建立。`0004`（把全域提前天數複製到各項目）與 `0007`（清除 Google token）的資料轉換在空資料庫上不會改到任何資料。CI 每次都在空資料庫上跑完全部 migration，確認能從頭建起。
- 確認：Neon → Tables 看得到 `maintenance_items`、`digests`、`line_links` 等資料表，且 `drizzle.__drizzle_migrations` 的列數與 `src/db/migrations` 裡的 `.sql` 檔數相同（目前 10 列）。

### 3.4 Resend（需要自己的網域）

沒有網域時跳過本節，正式環境不設定 `RESEND_API_KEY`、`EMAIL_FROM`。

1. Domains → Add Domain，輸入寄信用的**子網域**（例如 `mail.<網域>`；Resend 建議不要用主網域寄信）。
2. 依畫面在 DNS 加上 Resend 產生的 DKIM、SPF（與 Return-Path）紀錄，數值必須完全相同。CNAME 紀錄不要開 Cloudflare 之類的 proxy。通常 15 分鐘內完成驗證，最久可能 72 小時。
3. 狀態變成 **Verified** 後，加上 DMARC：在 `_dmarc.mail.<網域>` 加 TXT 紀錄 `v=DMARC1; p=none;`。確認信件都通過後，再考慮改成 `quarantine`。
4. API Keys → Create：權限選只能寄信，Domain 限定上面的子網域。
5. 免費方案：每天 100 封、每月 3,000 封。額度用完屬於不重試的錯誤，補寄後會標記 `failed`。

### 3.5 Google OAuth

1. Google Cloud Console → APIs & Services → Credentials → 建立 OAuth client（Web application），**與本機用的 client 分開**。
2. **Authorized JavaScript origins**：`https://<網址>`
3. **Authorized redirect URIs**：`https://<網址>/api/auth/callback/google`（大小寫、`https`、結尾都要完全相同；不能用萬用字元）
4. OAuth consent screen：
   - 只使用基本範圍（`openid`、`email`、`profile`），不需要送審。
   - Audience → **Publish app**，發布狀態改為 **In production**，任何 Google 帳號都能登入。
   - 未做品牌驗證時，同意畫面只顯示網域，不顯示 App 名稱與圖示；不影響登入。
5. 本機的 OAuth client 登記 `http://localhost:3000` 與 `http://localhost:3000/api/auth/callback/google`。

### 3.6 Vercel

1. Add New → Project，匯入 GitHub repo。Framework 自動偵測為 Next.js，Build Command 用預設的 `next build`。
2. Node.js：`package.json` 的 `engines`（`>=26`）優先於專案設定，Vercel 會用最新的 26.x。
3. 依第 2 節設定 Production 環境變數，然後部署（或 Redeploy）。
4. 有自己的網域時：Settings → Domains 加上網域，依指示設定 DNS，再 Redeploy 一次，並確認 `BETTER_AUTH_URL`、`APP_URL` 與 Google OAuth 登記的網址完全一致。
5. Settings → Deployment Protection：維持預設（Standard Protection＋Vercel Authentication）。
6. 確認 Settings → Functions 的區域是 Singapore（`sin1`，來自 `vercel.json`）。

### 3.7 Vercel Cron

`vercel.json` 定義兩個排程，**只在 Production 部署上執行**：

| 路徑 | 排程 | Hobby 實際觸發時間 |
| :--- | :--- | :--- |
| `/api/cron/digest` | `0 0 * * *` | 00:00～00:59 UTC＝台灣 08:00～08:59 |
| `/api/cron/digest-retry` | `0 3 * * *` | 03:00～03:59 UTC＝台灣 11:00～11:59 |

- Hobby 的精準度是每小時（±59 分），符合 PRD 第 7 節「08:00～09:00 寄出」。需要準時到分鐘時，可升級 Pro，或改用外部排程服務帶 `CRON_SECRET` 呼叫。
- Vercel 不會重試失敗的排程，偶爾也可能觸發兩次。兩個排程都可以安全重跑，不會重寄。
- 單次執行上限與函式相同（Hobby 300 秒）。

### 3.8 LINE

分兩段：3.8.1 在部署前就能做，3.8.2 需要正式網址，**部署完成後**才能做。

#### 3.8.1 部署前

1. 在 [LINE Official Account Manager](https://manager.line.biz) 建立官方帳號，並啟用 Messaging API（會產生 Messaging API channel）。
2. 在 [LINE Developers](https://developers.line.biz/console/) 的**同一個 Provider** 下建立 LINE Login channel（App types 勾 Web app）。Provider 不同時，兩邊的使用者識別碼不同，連結後查不到好友狀態；channel 建立後不能換 Provider。
3. LINE Login channel → Basic settings → **Linked LINE Official Account** 選上面的官方帳號。沒有設定時，同意畫面後不會出現「加入好友」。
4. LINE Login channel → LINE Login → **Callback URL** 加入 `http://localhost:3000/api/line/callback`（本機用）。
5. 不需要申請 Email 權限：本站只要求 `openid`。
6. 把 5 個 `LINE_*` 環境變數填進 `.env.local` 與 Vercel（第 2 節）。

#### 3.8.2 部署後

1. LINE Login channel → LINE Login → **Callback URL** 另起一行加入 `https://<網址>/api/line/callback`，保留本機那一行。必須與正式網址完全一致。（LINE 文件沒有明寫可登記多個網址；若畫面不接受第二行，在同一個 Provider 下另建一個正式用的 LINE Login channel。）
2. LINE Login channel 的狀態由 **Developing** 改為 **Published**（點頁面上方的狀態）。Developing 時只有角色為 Admin 或 Tester 的人能連結。**發布後不能改回 Developing**，建議先用自己的帳號走完 4.5，再發布。
3. Messaging API channel → Messaging API → **Webhook URL** 填 `https://<網址>/api/line/webhook`，按 Update。
4. 打開 **Use webhook**。
5. 按 **Verify**，顯示 Success。LINE 送出一個有簽章、沒有事件的請求，網站驗證簽章後回 200。
6. 確認 4.5 的項目。

## 4. 部署後確認清單

每次正式部署後（至少第一次，以及每次改動排程、寄信、登入相關程式時）逐項確認。

### 4.1 建置

- [ ] Build log 開頭顯示使用 pnpm 12（`package.json` 的 `packageManager`）。若不是，在 Production 加環境變數 `ENABLE_EXPERIMENTAL_COREPACK=1` 後 Redeploy（Vercel 文件只在 Yarn 段落說明這個變數，需實際確認）。
- [ ] Build log 顯示 Node.js 26.x。
- [ ] 開一個 PR：Vercel 的部署狀態為 Canceled（不建置 Preview），CI 照常執行。

### 4.2 基本

- [ ] 首頁、`/about`、`/auth`、`/emergency` 不需登入即可開啟
- [ ] 未登入開啟 `/dashboard` 會導向 `/auth`
- [ ] `/about` 的內容與實際上線的功能一致

### 4.3 登入與使用者 IP

- [ ] Google 登入成功，回到儀表板；第一次登入出現歡迎視窗
- [ ] 在 Neon 的 SQL Editor 執行下列查詢，結果是自己的公網 IP（可用任一「查詢我的 IP」網站比對），而不是空值或以逗號分隔的多個 IP：

  ```sql
  select ip_address from session order by created_at desc limit 1;
  ```

  Better Auth 從 `X-Forwarded-For` 取得 IP，用於登入次數限制（每個 IP 10 秒內 3 次）。讀不到時，全站會共用同一個限額。
- [ ] Vercel → Logs 沒有 `Rate limiting could not determine a client IP` 警告

### 4.4 主要流程

- [ ] **Starter Pack**：從「使用模板」勾選幾個模板建立，儀表板上的數量正確
- [ ] **完成並復原**：完成一筆週期提醒，到期日往後推；按復原，到期日回到原本的日期
- [ ] **手冊**：登出狀態下開啟每一本手冊
- [ ] **登出**：在設定頁登出後回到首頁，重新整理不會看到前一位使用者的資料
- [ ] **刪除帳號**：用另一個 Google 帳號登入、建立提醒後刪除帳號（需重新以 Google 驗證）。回到首頁後，在 Neon 執行 `select count(*) from "user" where email = '<該帳號>';` 結果為 0
- [ ] Vercel 的函式 log 沒有資料庫連線數過多或 SSL 相關錯誤

### 4.5 LINE 連結

- [ ] 設定頁按「連結 LINE」→ LINE 同意畫面 → 出現加入好友的畫面 → 回到設定頁，顯示「已連結 LINE」與今天的日期，網址沒有 `?line=`
- [ ] 在 LINE **封鎖**官方帳號，重新整理設定頁：顯示「尚未加入好友（或已封鎖）」。解除封鎖後再重新整理：恢復「已連結 LINE」（確認 webhook 正常）
- [ ] 按「解除連結」並確認：回到「尚未連結 LINE」；在 Neon 執行 `select count(*) from line_links;`，結果少一筆
- [ ] 用手機的瀏覽器連結一次：從 LINE app 回到的是**原本的瀏覽器**。若在別的瀏覽器開啟，會顯示「連結逾時，請在 10 分鐘內、用同一個瀏覽器完成」
- [ ] 不帶簽章呼叫 webhook 回 401：`curl.exe -i -X POST https://<網址>/api/line/webhook`

### 4.6 排程（手動觸發，不寄給真實使用者）

只有已連結 LINE 且是官方帳號好友的使用者會有摘要，先完成 4.5 的連結。

手動觸發等於「提早執行當天的排程」：同一天不會重寄，但當下所有使用者的提醒都會被評估。因此**只在正式環境只有自己一個帳號時**進行。

PowerShell（`<CRON_SECRET>` 換成 Vercel 上設定的值，執行完關掉終端機）：

```powershell
curl.exe -i https://<網址>/api/cron/digest
curl.exe -i -H "Authorization: Bearer <CRON_SECRET>" https://<網址>/api/cron/digest
```

- [ ] 不帶 header 的請求回 401；`/api/cron/digest-retry` 也一樣
- [ ] Vercel → Settings → Cron Jobs 看得到兩個排程，路徑與時間正確

有網域、已設定 Resend 時，先建立一筆**今天到期**的提醒，再帶 header 呼叫：

- [ ] 回應只有計數，`sent` ≥ 1
- [ ] 收到信：寄件者是自己的網域，主旨格式為「今天有 N 件提醒・M/D（週）｜超越初級大人」
- [ ] 信件內容：今日區塊與 3 天內預告正確，沒有備註；連結都指向正式網址的 `/dashboard`
- [ ] 沒有被歸到垃圾信（若有，檢查 SPF、DKIM、DMARC）
- [ ] 再呼叫一次 `/api/cron/digest` 與 `/api/cron/digest-retry`：沒有收到第二封（US-16-AC1）
- [ ] 隔天早上 8～9 點之間自動收到信；Vercel log 有兩個排程的執行紀錄

沒有網域、未設定 Resend 時，帶 header 呼叫的回應中，當天的摘要計入 `failed`，但實際上沒有嘗試寄出：摘要維持 `pending`，補寄排程也不會把它標記為 `failed`，登入後不會出現失敗提示。

### 4.7 回應標頭與隱私

- [ ] 開發者工具 → Network，任一頁面與 API 的回應帶有 `Content-Security-Policy`、`X-Frame-Options: DENY`、`X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy`、`Strict-Transport-Security`，沒有 `X-Powered-By`
- [ ] `/api/me/digest-alert` 與 `/api/cron/*` 的回應帶 `Cache-Control: no-store`
- [ ] `localStorage`、IndexedDB、Cache Storage 中沒有個人資料，也沒有註冊任何 Service Worker

### 4.8 無障礙（只能人工確認）

自動化的 axe 檢查已在 E2E 執行；以下項目需在正式網址上人工確認（`DEVELOPMENT_PLAN.md` 第 6 節）：

- [ ] 螢幕閱讀器朗讀：Toast、狀態徽章、開關、抽屜標題（Windows 用 NVDA，手機用 VoiceOver 或 TalkBack）
- [ ] 手機上的 Bottom Sheet 與點擊範圍
- [ ] Focus Ring 在各種底色上都清楚
- [ ] Tab 順序與畫面順序一致

## 5. 出問題時先看哪裡

| 症狀 | 先檢查 |
| :--- | :--- |
| Google 登入出現 `redirect_uri_mismatch` | Google OAuth 的 redirect URI 與 `BETTER_AUTH_URL` 是否完全一致（含 `https`、無結尾 `/`） |
| 登入後又被導回 `/auth` | `BETTER_AUTH_URL`、`BETTER_AUTH_SECRET` 是否設定，改完是否重新部署 |
| 按登入後出現失敗訊息，Network 看到 `/api/auth/sign-in/social` 回 429 | 4.3 的 IP 查詢：IP 是空值時，所有人共用同一個限額 |
| 頁面出現資料庫錯誤 | `DATABASE_URL` 是否為 pooled 網址；新的 migration 是否已執行（3.3） |
| 排程沒有執行 | 是否為 Production 部署、`CRON_SECRET` 是否設定、Vercel log 的排程紀錄 |
| 排程有執行但沒收到信，也沒有提示 | `RESEND_API_KEY`、`EMAIL_FROM`、`APP_URL` 是否都有設定（缺一個就維持 `pending`） |
| 出現站內失敗提示 | `digests.last_error`、Resend 後台的 log、網域驗證狀態、當日額度 |
| 按「連結 LINE」後，LINE 顯示 400 或 redirect_uri 錯誤 | LINE Login 的 Callback URL 是否與目前的網址完全一致（3.8.2） |
| 設定頁顯示「目前無法連結 LINE」 | `LINE_LOGIN_*`、`LINE_MESSAGING_ACCESS_TOKEN` 是否設定，改完是否重新部署 |
| 設定頁顯示「LINE 的驗證沒有通過」 | Vercel log 的 `LINE token／verify／profile failed`：`token` 400 多半是 Login channel secret 不對；`profile` 401 是 access token 不對 |
| 別人連結時在 LINE 出錯，自己可以 | LINE Login channel 是否已改為 Published |
| 已是好友卻顯示尚未加入好友 | 兩個 channel 是否在同一個 Provider；Use webhook 是否打開 |
| Webhook 的 Verify 失敗（401） | `LINE_MESSAGING_CHANNEL_SECRET` 要用 **Messaging API** channel 的，不是 LINE Login 的 |
| 信件連結打開是 localhost | `APP_URL` 沒有改成正式網址 |
| PR 的 Vercel 部署顯示 Canceled | 正常：不建置 Preview（第 1 節） |
