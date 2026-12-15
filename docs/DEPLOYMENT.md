# Deployment｜環境設定與上線檢查清單

本文件記錄每個環境需要的設定、正式環境的建置步驟，以及部署後要逐項確認的事。程式邏輯由自動化測試涵蓋；這裡列的是**只有部署後才能確認**的設定與整合。

服務選擇見 `DEVELOPMENT_PLAN.md` 第 1 節：Vercel（Hobby）、PostgreSQL（Neon 或 Supabase 免費方案）、Better Auth（Google）、Resend、Vercel Cron。

---

## 1. 環境總覽

| 環境 | 用途 | 資料庫 | 寄信 | 排程 |
| :--- | :--- | :--- | :--- | :--- |
| **本機開發** | `pnpm dev`，手動測試 | Docker Compose 的 `adulting_pro` | 不設定（摘要停在 `pending`）或用 `onboarding@resend.dev` 寄給自己 | 手動 `curl` 呼叫 `/api/cron/*` |
| **本機測試** | `pnpm test`、CI | `adulting_pro_test`（每次執行重建） | 測試替身（`fakeSender`），不寄信 | 測試直接呼叫 |
| **正式（Production）** | Vercel 上的正式網址 | Neon／Supabase | Resend＋已驗證網域 | Vercel Cron（`vercel.json`） |

不另設 Preview 環境：Google OAuth 的重新導向網址必須事先登記，而 Vercel 每個 Preview 的網址都不同，登入會失敗。需要時再評估。

## 2. 環境變數

`.env.example` 是本機的範本。沒有 `NEXT_PUBLIC_` 前綴的變數只在伺服器端使用，不會出現在瀏覽器。

| 變數 | 本機開發（`.env.local`） | 本機測試 | 正式（Vercel → Settings → Environment Variables，只勾 Production） |
| :--- | :--- | :--- | :--- |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/adulting_pro` | 不讀；用 `TEST_DATABASE_URL` 或預設的 `adulting_pro_test` | 雲端資料庫的**連線池（pooled）**網址，需 `sslmode=require` |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` 產生 | 不需要 | **另外產生一組**，不可與本機共用 |
| `BETTER_AUTH_URL` | `http://localhost:3000` | 不需要 | 正式網址，例如 `https://<網域>`（不加結尾 `/`） |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | 本機用的 OAuth client | 不需要 | 正式用的 OAuth client（建議與本機分開） |
| `RESEND_API_KEY` | 可留空（不寄信） | 不需要 | 正式網域的 API key，權限選 **Sending access** |
| `EMAIL_FROM` | `onboarding@resend.dev`（只能寄到自己的 Resend 帳號信箱） | 不需要 | 已驗證網域的寄件地址，例如 `超越初級大人 <digest@<網域>>` |
| `APP_URL` | `http://localhost:3000` | 不需要 | 與 `BETTER_AUTH_URL` 相同的正式網址 |
| `CRON_SECRET` | 任意字串，手動 `curl` 時使用 | 測試內自行設定 | `openssl rand -base64 32` 產生；Vercel Cron 會自動帶上 |

注意：

- `RESEND_API_KEY`、`EMAIL_FROM`、`APP_URL` 任一未設定時不寄信，摘要維持 `pending`，也不會出現站內失敗提示。上線後「完全沒收到信、也沒有提示」時，先檢查這三個變數。
- `CRON_SECRET` 未設定時，所有 `/api/cron/*` 請求都回 401，排程不會執行。
- 改完 Vercel 的環境變數後要**重新部署**才會生效。

## 3. 正式環境建置步驟

### 3.1 資料庫（Neon 或 Supabase）

1. 建立專案，區域選離使用者近的（例如新加坡），並與 Vercel 函式的區域一致或相近。
2. 取得兩種連線網址：
   - **連線池（pooled）**：給 Vercel 上的 `DATABASE_URL`。Serverless 函式會同時開很多連線，必須經過連線池。
   - **直連（direct）**：只給本機執行 migration 用。
3. 在本機對正式資料庫執行 migration（指令列的變數會優先於 `.env.local`）：

   ```bash
   DATABASE_URL="<直連網址>" pnpm db:migrate
   ```

   每次 schema 有新的 migration，都要在部署**之前**先執行這一步。不使用 `drizzle-kit push`。
4. 直連網址不要存進任何檔案或 Vercel。

### 3.2 Google OAuth

1. Google Cloud Console → APIs & Services → Credentials → 建立 OAuth client（Web application）。
2. **Authorized JavaScript origins**：`https://<網域>`
3. **Authorized redirect URIs**：`https://<網域>/api/auth/callback/google`
4. OAuth consent screen：
   - 只申請基本範圍（email、profile、openid）。
   - 發布狀態為「Testing」時，只有列在 Test users 的帳號能登入，適合作品集展示期間；要開放給任何人時再改為「In production」。
5. 本機的 OAuth client 另外登記 `http://localhost:3000` 與 `http://localhost:3000/api/auth/callback/google`。

### 3.3 Resend

1. 新增網域，依指示在 DNS 加上 SPF、DKIM 紀錄（建議同時設定 DMARC），等狀態變成 Verified。
2. 建立 API key，權限選 Sending access，只限這個網域。
3. 免費方案有每日與每月寄送上限（以 Resend 官網為準）；用量接近上限時，「當日額度用完」屬於不重試的錯誤，補寄後會標記 `failed`。

### 3.4 Vercel

1. 匯入 GitHub repo，Framework 自動偵測為 Next.js，Build Command 用預設的 `next build`。
2. 依第 2 節設定 Production 環境變數。
3. 部署後到 Settings → Domains 設定網域，確認 `BETTER_AUTH_URL`、`APP_URL` 與 Google OAuth 登記的網址完全一致。
4. Cron：`vercel.json` 定義兩個排程，**只在 Production 部署上執行**：
   - `/api/cron/digest`：`0 0 * * *`（台灣 08:00）
   - `/api/cron/digest-retry`：`0 3 * * *`（台灣 11:00）
   - Hobby 方案的排程可能在指定時間後的 1 小時內任一時刻觸發。

## 4. 部署後確認清單

每次正式部署後（至少第一次與每次改動排程、寄信、登入相關程式時）逐項確認。

### 4.1 基本

- [ ] 首頁、`/about`、`/auth` 不需登入即可開啟
- [ ] 未登入開啟 `/dashboard` 會導向 `/auth`
- [ ] `/about` 的內容與實際上線的功能一致（「開發中」標示正確）

### 4.2 登入與資料庫

- [ ] Google 登入成功，回到儀表板；第一次登入出現歡迎視窗
- [ ] 建立、編輯、完成、復原提醒都能正常寫入（資料庫連線與 migration 正確）
- [ ] 在設定頁登出後回到首頁，重新整理不會看到前一位使用者的資料
- [ ] Vercel 的函式 log 沒有資料庫連線數過多或 SSL 相關錯誤

### 4.3 排程安全

- [ ] 不帶 header 呼叫 `https://<網域>/api/cron/digest` 與 `/api/cron/digest-retry`，都回 401
- [ ] Vercel → Settings → Cron Jobs 看得到兩個排程，路徑與時間正確

### 4.4 每日摘要（實際寄信）

準備：用一個 Google 帳號登入，建立一筆**今天到期**的提醒。

- [ ] 在 Cron Jobs 頁面手動執行 `/api/cron/digest`，回應只有計數，`sent` ≥ 1
- [ ] 收到信：寄件者是自己的網域、主旨格式為「今天有 N 件提醒・M/D（週）｜超越初級大人」
- [ ] 信件內容：今日區塊與 3 天內預告正確；沒有備註或 Vault 內容；「打開提醒」與各項目連結都連到正式網址的 `/dashboard`
- [ ] 收件匣檢查：沒有被歸到垃圾信（若有，檢查 SPF／DKIM／DMARC）
- [ ] 再手動執行一次 `/api/cron/digest`：沒有收到第二封（US-16-AC1）
- [ ] 手動執行 `/api/cron/digest-retry`：沒有收到第二封
- [ ] 隔天早上 8～9 點之間自動收到信（Cron 真的有觸發）；Vercel log 有兩個排程的執行紀錄

### 4.5 寄送失敗與站內提示

在正式環境不製造失敗；若要確認，依 README「Daily digest email」在本機重現。上線後若真的發生：

- [ ] 摘要狀態為 `failed` 時，登入後所有頁面上方出現「今天的提醒信沒有寄出…」提示
- [ ] 「查看需處理項目」把儀表板切到「需處理」
- [ ] 檢查 `digests.last_error` 找原因（只在資料庫裡，不會回傳給前端）

### 4.6 回應標頭與隱私

- [ ] 瀏覽器開發者工具確認 `/api/me/digest-alert` 與 `/api/cron/*` 回應帶 `Cache-Control: no-store`
- [ ] `localStorage`、IndexedDB 中沒有個人資料（Service Worker 完成後一併確認 cache 內容）

## 5. 出問題時先看哪裡

| 症狀 | 先檢查 |
| :--- | :--- |
| Google 登入後出現 redirect_uri_mismatch | Google OAuth 的 redirect URI 與 `BETTER_AUTH_URL` 是否完全一致（含 `https`、無結尾 `/`） |
| 登入後又被導回 `/auth` | `BETTER_AUTH_URL`、`BETTER_AUTH_SECRET` 是否設定，改完是否重新部署 |
| 排程沒有執行 | 是否為 Production 部署、`CRON_SECRET` 是否設定、Cron Jobs 頁面的執行紀錄 |
| 排程有執行但沒收到信，也沒有提示 | `RESEND_API_KEY`、`EMAIL_FROM`、`APP_URL` 是否都有設定（缺一個就維持 `pending`） |
| 出現站內失敗提示 | `digests.last_error`、Resend 後台的 log、網域驗證狀態、當日額度 |
| 信件連結打開是 localhost | `APP_URL` 沒有改成正式網址 |
