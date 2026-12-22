# Deployment｜環境設定與上線檢查清單

本文件記錄每個環境需要的設定、正式環境的建置步驟，以及部署後要逐項確認的事。程式邏輯由自動化測試涵蓋；這裡列的是**只有部署後才能確認**的設定與整合。

服務：Vercel（Hobby）、Neon（Free，AWS 新加坡）、Better Auth（Google）、LINE（LINE Login 用來連結，Messaging API 用來推送每日摘要與追蹤好友狀態）、Vercel Cron。選擇理由見 `DEVELOPMENT_PLAN.md` 第 1 節。

---

## 1. 環境總覽

| 環境 | 用途 | 資料庫 | 推送 | 排程 |
| :--- | :--- | :--- | :--- | :--- |
| **本機開發** | `pnpm dev`，手動測試 | Docker Compose 的 `adulting_pro` | 不設定 `LINE_MESSAGING_ACCESS_TOKEN`（摘要停在 `pending`），或設定後推送給自己（會用掉正式帳號的額度） | 手動 `curl` 呼叫 `/api/cron/*` |
| **本機測試／CI** | `pnpm test`、`pnpm test:e2e` | `adulting_pro_test`、`adulting_pro_e2e`（每次執行重建） | 不推送（假的 LINE） | 測試直接呼叫 |
| **正式（Production）** | Vercel 上的正式網址 | Neon（新加坡） | LINE 官方帳號 | Vercel Cron（`vercel.json`） |

### 不建置 Preview

`vercel.json` 的 `ignoreCommand` 只讓 `VERCEL_ENV=production` 的部署進入 build；其他分支與 PR 的部署會被取消（狀態 `CANCELED`）。原因：

- Google OAuth 的 redirect URI 必須事先登記、完全相同、不能用萬用字元，而每個 Preview 的網址都不同，登入會失敗。
- 合併前的檢查由 CI 負責：Playwright 在每個 PR 上對 production build 跑登入、Starter Pack、完成與復原、手冊、刪除帳號與 axe。
- 不必替 Preview 準備資料庫，也不會有 Preview 連到正式資料庫或推送真實訊息的風險。

即使日後開啟 Preview，也不會推送真實的摘要：Vercel Cron 只在 Production 部署上執行，而 `LINE_*`、`CRON_SECRET` 只設在 Production（沒有它們就不推送、`/api/cron/*` 一律回 401）。

## 2. 環境變數

`.env.example` 是本機的範本。沒有 `NEXT_PUBLIC_` 前綴的變數只在伺服器端使用，不會出現在瀏覽器。

正式環境的變數在 Vercel → Settings → Environment Variables 設定：**Environment 只勾 Production**，類型選 **Secret**（儲存後無法再讀出，只能覆寫）。

| 變數 | 本機開發（`.env.local`） | 正式 |
| :--- | :--- | :--- |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/adulting_pro` | Neon 的**連線池（pooled）**網址：主機名稱含 `-pooler`，保留 Neon 給的 `sslmode` 等參數 |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` 產生 | **另外產生一組**，不可與本機共用 |
| `BETTER_AUTH_URL` | `http://localhost:3000` | 正式網址，例如 `https://<網址>`（不加結尾 `/`） |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | 本機用的 OAuth client | 正式用的 OAuth client（與本機分開） |
| `APP_URL` | `http://localhost:3000` | 與 `BETTER_AUTH_URL` 相同的正式網址。摘要卡片「打開儀表板」按鈕的網址 |
| `LINE_LOGIN_CHANNEL_ID` / `LINE_LOGIN_CHANNEL_SECRET` | LINE Login channel → Basic settings | 同左（本機與正式共用同一個 channel，見 3.7） |
| `LINE_MESSAGING_CHANNEL_SECRET` | Messaging API channel → Basic settings | 同左。驗證 webhook 簽章 |
| `LINE_MESSAGING_ACCESS_TOKEN` | Messaging API channel → Messaging API → Channel access token (long-lived) | 同左。查詢好友狀態、推送每日摘要 |
| `LINE_OA_BASIC_ID` | 官方帳號的 Basic ID，含 `@` | 同左。「加入官方帳號好友」的連結 |
| `CRON_SECRET` | 任意字串，手動 `curl` 時使用 | `openssl rand -base64 32` 產生；Vercel Cron 會以 `Authorization: Bearer <CRON_SECRET>` 帶上 |

注意：

- `LINE_MESSAGING_ACCESS_TOKEN`、`APP_URL` 任一未設定時不推送，摘要維持 `pending`，也不會出現站內失敗提示。
- `CRON_SECRET` 未設定時，所有 `/api/cron/*` 請求都回 401，排程不會執行。
- `LINE_LOGIN_*` 或 `LINE_MESSAGING_ACCESS_TOKEN` 未設定時，按「連結 LINE」會顯示「目前無法連結 LINE」。`LINE_MESSAGING_CHANNEL_SECRET` 未設定時，webhook 一律回 401。
- `LINE_AUTH_BASE_URL`、`LINE_API_BASE_URL` 只給 E2E 用，本機與 Vercel 都**不要設定**。
- 改完 Vercel 的環境變數後要**重新部署**才會生效（Deployments → 最新的 Production 部署 → Redeploy）。
- `openssl` 在 Windows 上可用 Git Bash 執行。

## 3. 正式環境建置步驟

依序進行。帳號註冊、網域、各平台的 secret 都由專案擁有者在各平台操作。

### 3.1 決定正式網址

| 情況 | 網站網址 |
| :--- | :--- |
| **沒有網域**（目前） | Vercel 給的 `https://<專案>.vercel.app` |
| **有自己的網域** | 例如 `https://adulting.<網域>`（子網域，主網域可留給其他用途） |

每日摘要透過 LINE 推送，不需要自己的網域。之後才買網域時，改 `BETTER_AUTH_URL`、`APP_URL`、Google OAuth 的網址，以及 LINE 的 Callback URL 與 Webhook URL（3.7），並重新部署；登入 cookie 跟著網域，所有人要重新登入一次。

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
- 第一次對空資料庫執行時，`0000`～`0010` 會依序全部建立。`0004`（把全域提前天數複製到各項目）與 `0007`（清除 Google token）的資料轉換在空資料庫上不會改到任何資料。CI 每次都在空資料庫上跑完全部 migration，確認能從頭建起。
- 確認：Neon → Tables 看得到 `maintenance_items`、`digests`、`line_links` 等資料表，且 `drizzle.__drizzle_migrations` 的列數與 `src/db/migrations` 裡的 `.sql` 檔數相同（目前 11 列）。

### 3.4 Google OAuth

1. Google Cloud Console → APIs & Services → Credentials → 建立 OAuth client（Web application），**與本機用的 client 分開**。
2. **Authorized JavaScript origins**：`https://<網址>`
3. **Authorized redirect URIs**：`https://<網址>/api/auth/callback/google`（大小寫、`https`、結尾都要完全相同；不能用萬用字元）
4. OAuth consent screen：
   - 只使用基本範圍（`openid`、`email`、`profile`），不需要送審。
   - Audience → **Publish app**，發布狀態改為 **In production**，任何 Google 帳號都能登入。
   - 未做品牌驗證時，同意畫面只顯示網域，不顯示 App 名稱與圖示；不影響登入。
5. 本機的 OAuth client 登記 `http://localhost:3000` 與 `http://localhost:3000/api/auth/callback/google`。

### 3.5 Vercel

1. Add New → Project，匯入 GitHub repo。Framework 自動偵測為 Next.js，Build Command 用預設的 `next build`。
2. Node.js：`package.json` 的 `engines`（`>=26`）優先於專案設定，Vercel 會用最新的 26.x。
3. 依第 2 節設定 Production 環境變數，然後部署（或 Redeploy）。
4. 有自己的網域時：Settings → Domains 加上網域，依指示設定 DNS，再 Redeploy 一次，並確認 `BETTER_AUTH_URL`、`APP_URL` 與 Google OAuth 登記的網址完全一致。
5. Settings → Deployment Protection：維持預設（Standard Protection＋Vercel Authentication）。
6. 確認 Settings → Functions 的區域是 Singapore（`sin1`，來自 `vercel.json`）。

### 3.6 Vercel Cron

`vercel.json` 定義兩個排程，**只在 Production 部署上執行**：

| 路徑 | 排程 | Hobby 實際觸發時間 |
| :--- | :--- | :--- |
| `/api/cron/digest` | `0 0 * * *` | 00:00～00:59 UTC＝台灣 08:00～08:59 |
| `/api/cron/digest-retry` | `0 3 * * *` | 03:00～03:59 UTC＝台灣 11:00～11:59 |

- Hobby 的精準度是每小時（±59 分），符合 PRD 第 7 節「08:00～09:00 之間送出」。需要準時到分鐘時，可升級 Pro，或改用外部排程服務帶 `CRON_SECRET` 呼叫。
- Vercel 不會重試失敗的排程，偶爾也可能觸發兩次。兩個排程都可以安全重跑，不會重複推送。
- 單次執行上限與函式相同：兩個排程路由都設 `maxDuration = 300`（Hobby 開啟 Fluid compute 時的上限；Settings → Functions 確認 Fluid compute 為開啟）。時間快用完時排程會自己停下，回應的 `outOfTime` 是沒輪到的摘要數：主排程留給補送，補送標記為寄送失敗。

### 3.7 LINE

分兩段：3.7.1 在部署前就能做，3.7.2 需要正式網址，**部署完成後**才能做。

#### 3.7.1 部署前

1. 在 [LINE Official Account Manager](https://manager.line.biz) 建立官方帳號，並啟用 Messaging API（會產生 Messaging API channel）。
2. 在 [LINE Developers](https://developers.line.biz/console/) 的**同一個 Provider** 下建立 LINE Login channel（App types 勾 Web app）。Provider 不同時，兩邊的使用者識別碼不同，連結後查不到好友狀態；channel 建立後不能換 Provider。
3. LINE Login channel → Basic settings → **Linked LINE Official Account** 選上面的官方帳號。沒有設定時，同意畫面後不會出現「加入好友」。
4. LINE Login channel → LINE Login → **Callback URL** 加入 `http://localhost:3000/api/line/callback`（本機用）。
5. 不需要申請 Email 權限：本站只要求 `openid`。
6. 把 5 個 `LINE_*` 環境變數填進 `.env.local` 與 Vercel（第 2 節）。

#### 3.7.2 部署後

1. LINE Login channel → LINE Login → **Callback URL** 另起一行加入 `https://<網址>/api/line/callback`，保留本機那一行。必須與正式網址完全一致。（LINE 文件沒有明寫可登記多個網址；若畫面不接受第二行，在同一個 Provider 下另建一個正式用的 LINE Login channel。）
2. LINE Login channel 的狀態由 **Developing** 改為 **Published**（點頁面上方的狀態）。Developing 時只有角色為 Admin 或 Tester 的人能連結。**發布後不能改回 Developing**，先用自己的帳號走完 4.5 與 4.6（實際收到推送），再發布。
3. Messaging API channel → Messaging API → **Webhook URL** 填 `https://<網址>/api/line/webhook`，按 Update。
4. 打開 **Use webhook**。
5. 按 **Verify**，顯示 Success。LINE 送出一個有簽章、沒有事件的請求，網站驗證簽章後回 200。
6. 確認 4.5 的項目。

#### 3.7.3 額度

官方帳號輕用量方案每月 200 則，不能加購（PRD §7.6）。每月在 LINE Official Account Manager 查看一次用量。額度用完時，當次排程停止推送，補送後仍失敗的摘要標記為 `failed`，使用者看到站內提示；下個月重置後自動恢復。

## 4. 部署後確認清單

每次正式部署後（至少第一次，以及每次改動排程、推送、登入相關程式時）逐項確認。

### 4.1 建置

- [ ] Build log 開頭顯示使用 pnpm 12（`package.json` 的 `packageManager`）。若不是，在 Production 加環境變數 `ENABLE_EXPERIMENTAL_COREPACK=1` 後 Redeploy（Vercel 文件只在 Yarn 段落說明這個變數，需實際確認）。
- [ ] Build log 顯示 Node.js 26.x。
- [ ] 開一個 PR：Vercel 的部署狀態為 Canceled（不建置 Preview），CI 照常執行。

### 4.2 基本

- [ ] 首頁、`/about`、`/auth`、`/emergency` 不需登入即可開啟
- [ ] 未登入開啟 `/dashboard` 會導向 `/auth`
- [ ] 已登入開啟首頁會直接到 `/dashboard`（US-01-AC7）；未登入時看得到首頁與「使用 Google 登入」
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
- [ ] 再按一次「連結 LINE」：LINE 記得先前的同意，會**跳過同意畫面與加入好友的畫面**，直接回到設定頁，這是正常的。此時若不是好友（或已封鎖），設定頁會顯示「尚未加入好友（或已封鎖）」與加入好友的按鈕。要重看完整流程，先在 LINE 的設定中撤銷對本站的授權，再連結一次
- [ ] 用手機的瀏覽器連結一次：從 LINE app 回到的是**原本的瀏覽器**。若在別的瀏覽器開啟，會顯示「連結逾時，請在 10 分鐘內、用同一個瀏覽器完成」
- [ ] 不帶簽章呼叫 webhook 回 401：`curl.exe -i -X POST https://<網址>/api/line/webhook`

### 4.6 排程與推送（手動觸發）

只有已連結 LINE 且是官方帳號好友的使用者會有摘要，先完成 4.5 的連結。

手動觸發等於「提早執行當天的排程」：同一天不會重複推送，但當下所有已連結 LINE 的使用者都會被評估，**真的會收到訊息**。因此**只在已連結 LINE 的使用者只有自己時**進行（在 Neon 執行 `select count(*) from line_links;` 結果為 1）。

每人每天只有一份摘要，所以一天只能測一次。當天的摘要已建立時（例如早上的排程已經跑過），新建立的提醒不會加進去，請隔天再測。

PowerShell（`<CRON_SECRET>` 換成 Vercel 上設定的值，執行完關掉終端機）：

```powershell
curl.exe -i https://<網址>/api/cron/digest
curl.exe -i -H "Authorization: Bearer <CRON_SECRET>" https://<網址>/api/cron/digest
```

- [ ] 不帶 header 的請求回 401；`/api/cron/digest-retry` 也一樣
- [ ] Vercel → Settings → Cron Jobs 看得到兩個排程，路徑與時間正確

先建立一筆**今天到期**、備註有內容的提醒，再帶 header 呼叫：

- [ ] 回應只有計數，`sent` 為 1、`failed` 為 0
- [ ] 手機鎖定畫面與聊天列表的通知只有件數與日期，例如「今天有 1 件提醒・12/20（日）」，沒有項目名稱
- [ ] 卡片的今日區塊與 3 天內預告正確，狀態有符號與文字，沒有備註；手機與電腦版 LINE 都看得清楚
- [ ] 在手機按「打開儀表板」：在**手機的瀏覽器**（不是 LINE 內建的）開啟正式網址的 `/dashboard`
- [ ] 設定頁的最近一次狀態顯示「已送出」
- [ ] 再呼叫一次 `/api/cron/digest` 與 `/api/cron/digest-retry`：`sent` 都是 0，沒有收到第二則（US-16-AC1）
- [ ] 隔天以後有提醒的日子，早上 8～9 點之間自動收到；Vercel log 有兩個排程的執行紀錄
- [ ] 以上都通過後，把 LINE Login channel 改為 Published（3.7.2 第 2 步，不能改回）

`LINE_MESSAGING_ACCESS_TOKEN` 或 `APP_URL` 未設定時，摘要計入 `failed`，但實際上沒有嘗試推送：摘要維持 `pending`，補送排程也不會把它標記為 `failed`，登入後不會出現失敗提示。

### 4.7 回應標頭與隱私

- [ ] 開發者工具 → Network，任一頁面與 API 的回應帶有 `Content-Security-Policy`、`X-Frame-Options: DENY`、`X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy`、`Strict-Transport-Security`，沒有 `X-Powered-By`
- [ ] `/api/me/digest-alert`（已登入）與 `/api/cron/*`（帶正確的 `CRON_SECRET`）**成功（200）的回應**帶 `Cache-Control: no-store`。401 等錯誤回應沒有這個標頭，是正常的：內容只有固定的錯誤訊息，沒有個人資料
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
| 排程有執行但沒收到 LINE 訊息，也沒有提示 | `LINE_MESSAGING_ACCESS_TOKEN`、`APP_URL` 是否都有設定（缺一個就維持 `pending`）；設定頁是否為「已連結 LINE」；當天是否有提醒踩中節點 |
| 出現站內失敗提示 | `digests.last_error`：`401` 是 access token 不對；`monthly limit` 是每月額度用完；`400` 是卡片格式或收件者有誤（常見原因是兩個 channel 不在同一個 Provider）；`ran out of time` 是補送排程時間不夠，沒輪到這份（LINE 長時間逾時，看 Vercel 函式紀錄的 `digest: ran out of time`） |
| 按「連結 LINE」後，LINE 顯示 400 或 redirect_uri 錯誤 | LINE Login 的 Callback URL 是否與目前的網址完全一致（3.7.2） |
| 設定頁顯示「目前無法連結 LINE」 | `LINE_LOGIN_*`、`LINE_MESSAGING_ACCESS_TOKEN` 是否設定，改完是否重新部署 |
| 設定頁顯示「LINE 的驗證沒有通過」 | Vercel log 的 `LINE token／verify／profile failed`：`token` 400 多半是 Login channel secret 不對；`profile` 401 是 access token 不對 |
| 別人連結時在 LINE 出錯，自己可以 | LINE Login channel 是否已改為 Published |
| 已是好友卻顯示尚未加入好友 | 兩個 channel 是否在同一個 Provider；Use webhook 是否打開 |
| Webhook 的 Verify 失敗（401） | `LINE_MESSAGING_CHANNEL_SECRET` 要用 **Messaging API** channel 的，不是 LINE Login 的 |
| 卡片按鈕打開是 localhost | `APP_URL` 沒有改成正式網址 |
| PR 的 Vercel 部署顯示 Canceled | 正常：不建置 Preview（第 1 節） |
