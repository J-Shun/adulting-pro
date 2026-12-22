import { MoreDetails } from "./parts";

// Every kind of data the database keeps about a user, used or not (PRD
// 11.1). Change it together with src/db/schema.ts and auth-schema.ts.
const STORED = [
  {
    name: "Google 帳號資料",
    what: "名稱、Email、Google 帳號識別碼和大頭照網址",
    use: "辨識你的帳號。大頭照目前沒有用到",
    until: "刪除帳號時",
  },
  {
    name: "登入紀錄",
    what: "登入時間、IP 位址和瀏覽器資訊",
    use: "維持登入狀態。保存的 IP 位址和瀏覽器資訊目前沒有用到",
    until: "登出時刪除這次的紀錄，其餘最晚在刪除帳號時",
  },
  {
    name: "你建立的提醒",
    what: "名稱、分類、日期、週期、提前天數、是否列入每日摘要、備註和完成紀錄",
    use: "顯示提醒、算出下一次的日期、整理每日摘要",
    until: "刪除提醒或刪除帳號時",
  },
  {
    name: "通知設定",
    what: "是否暫停每日摘要",
    use: "決定要不要推送",
    until: "刪除帳號時",
  },
  {
    name: "LINE 連結",
    what: "LINE 使用者識別碼、連結時間，以及你是否為官方帳號的好友",
    use: "把每日摘要推送給你",
    until: "解除連結或刪除帳號時",
  },
  {
    name: "摘要紀錄",
    what: "每則摘要的日期、推送狀態，以及列了哪些提醒",
    use: "避免重複推送，並告訴你有沒有送出",
    until: "刪除帳號時",
  },
  {
    name: "批次建立紀錄",
    what: "一次建立多個提醒的時間和識別碼，不含提醒的內容",
    use: "避免重複建立",
    until: "刪除帳號時",
  },
  {
    name: "歡迎視窗的顯示時間",
    what: "第一次登入時歡迎視窗出現的時間",
    use: "讓它不再出現",
    until: "刪除帳號時",
  },
] as const;

const DISCARDED = [
  {
    name: "Google 登入憑證",
    text: "只用來確認你的身分，登入完成後就丟棄，不保存。",
  },
  {
    name: "LINE 連結憑證",
    text: "只用來確認是哪個 LINE 帳號，確認後就丟棄，不保存。",
  },
  {
    name: "LINE 的個人資料",
    text: "不保存 LINE 的暱稱、大頭照或 Email。",
  },
  {
    name: "Starter Pack 的回答",
    text: "Starter Pack 的回答不會保存，只用來挑出建議的提醒。",
  },
] as const;

/** The two lists of "我們保存哪些資料", and the details below them. */
export function StoredData() {
  return (
    <>
      <StoredTable />

      <h3 className="mt-2 text-lg font-semibold">用完就丟，不保存</h3>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {DISCARDED.map(({ name, text }) => (
          <div key={name}>
            <dt className="font-medium">{name}</dt>
            <dd className="text-muted-foreground">{text}</dd>
          </div>
        ))}
      </dl>

      <MoreDetails summary="LINE 好友狀態和摘要紀錄的細節">
        <p>是否為官方帳號的好友，依 LINE 通知我們的加入好友或封鎖更新。</p>
        <p>
          摘要紀錄還包含嘗試次數、LINE
          的訊息識別碼、避免重複推送的隨機代碼、錯誤訊息，以及每個提醒是在哪個時間點列入的。刪除提醒時，它在摘要裡的紀錄也會刪除。
        </p>
        <p>
          推送前，如果裡面的提醒都已經完成或處理掉，或你暫停了每日摘要、解除連結或封鎖官方帳號，就不推送，狀態記為「未推送」；11
          點重試後仍送不出去，記為「沒有送出」。
        </p>
      </MoreDetails>
    </>
  );
}

/**
 * One table for every width: rows become cards on a small screen. The roles
 * are written out because browsers drop a table's own once CSS changes its
 * display. The labels inside the cells are for the eye only, since a screen
 * reader already gets them from the column headers.
 */
function StoredTable() {
  return (
    <table
      role="table"
      aria-label="保存的資料"
      className="block md:table md:border-collapse md:overflow-hidden md:rounded-xl md:bg-card md:text-left"
    >
      <thead role="rowgroup" className="max-md:sr-only">
        <tr role="row" className="md:border-b-2">
          {["資料", "保存什麼", "用來做什麼", "何時刪除"].map((label) => (
            <th
              key={label}
              role="columnheader"
              scope="col"
              className="px-4 py-3 font-semibold whitespace-nowrap"
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="flex flex-col gap-3 md:table-row-group">
        {STORED.map(({ name, what, use, until }) => (
          <tr
            key={name}
            role="row"
            className="flex flex-col gap-2 rounded-xl border bg-card p-4 md:table-row md:rounded-none md:border-0 md:border-b md:p-0 md:last:border-b-0"
          >
            <th
              role="rowheader"
              scope="row"
              className="text-left font-semibold md:w-36 md:px-4 md:py-3 md:align-top"
            >
              {name}
            </th>
            <Cell label="保存什麼">{what}</Cell>
            <Cell label="用來做什麼">{use}</Cell>
            <Cell label="何時刪除">{until}</Cell>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Cell({ label, children }: { label: string; children: string }) {
  return (
    <td
      role="cell"
      className="flex gap-3 text-sm md:table-cell md:px-4 md:py-3 md:align-top"
    >
      <span
        aria-hidden
        className="w-20 shrink-0 text-muted-foreground md:hidden"
      >
        {label}
      </span>
      <span>{children}</span>
    </td>
  );
}
