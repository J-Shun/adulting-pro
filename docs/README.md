# 超越初級大人｜Adulting Pro

以台灣成年人的生活情境為核心，協助個人管理低頻但重要的生活維護事項、緊急應變資訊與重要聯絡資料。

## 核心模組（MVP）

1. **生活維護提醒**：自訂新增單次／週期項目、原始基準日推算、六種狀態、完成歷史（可復原最近一次完成）、停用／重新啟用與刪除。
2. **使用模板與台灣生活 Starter Pack**：儀表板的「使用模板」可挑選「模板包」或單一模板。MVP 只有一個模板包「台灣生活 Starter Pack」（首次登入的歡迎視窗也可直接開啟），以 4 題是／否引導，從 16 個台灣生活模板（報稅、保費、護照與信用卡效期、健檢、驗車、房租等）中勾選要建立的提醒；建立後在儀表板「待設定」區逐項補上日期或週期。模板只是方便填寫的預設，其他需求可自行新增提醒。
3. **Email 每日摘要提醒**：每日台灣時間（`Asia/Taipei`）早上 8～9 點寄至使用者的 Google 帳號信箱，彙整當日觸發提醒（到期前 N 天、到期當天、逾期第 1 天、逾期第 8 天），並附帶接下來 3 天內到期預告。
4. **緊急應變手冊**：具來源、地區、版本與查證日期，免登入可瀏覽，支援離線唯讀快取。
5. **生活資料索引（Life Vault，最小版）**：整理聯絡方式與文件存放位置，提供分類、搜尋與敏感項目遮罩；不是密碼管理器，不含檔案上傳與個資匯出。

## 文件

- [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md)：產品需求
- [USER_STORIES.md](USER_STORIES.md)：使用者故事
- [USER_FLOWS.md](USER_FLOWS.md)：核心流程
- [UI_SPECIFICATION.md](UI_SPECIFICATION.md)：介面規格
- [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md)：技術選型、資料模型與開發計畫

## 技術棧

Next.js（App Router）・TypeScript・PostgreSQL＋Drizzle ORM・Better Auth（Google）・TanStack Query・Tailwind CSS＋shadcn/ui・Serwist（PWA）・Resend＋React Email・Vitest／Playwright・Vercel

## 已確認原則

- 目標市場為台灣，繁體中文優先。
- 個人使用者優先；MVP 不做家庭共享。
- 僅支援 Google 登入；通知信只寄至 Google 帳號信箱，不提供自訂通知信箱。支援帳號刪除並清理關聯資料。
- 個人資料（提醒、Life Vault、設定）正式存放在伺服器的資料庫；在使用者的裝置上，只在網頁開著時暫存在瀏覽器記憶體，關掉分頁就消失，不寫入裝置硬碟。只有公開的緊急手冊可離線唯讀快取，登出或刪除帳號時保留已儲存的手冊。
- Starter Pack 只建立使用者勾選的項目；未補齊日期或週期的項目不會寄送提醒。
- 報稅、醫療、寵物照護與設備週期資訊必須有依據，不可將通用建議說成絕對規則。

## 後續規劃

- **AI 助理**：核心模組完成並驗收後導入；可提出提醒草稿、搜尋已查證內容並附來源。AI 是助理，不是 Agent：不自主寫入資料、不發布 SOP；日期、權限、排程由程式負責。
