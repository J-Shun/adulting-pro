import { cn } from "@/lib/utils";

// A drawing of the LINE message, with made-up reminders and a fixed date so
// the page stays static. page.test.tsx compares it with the real message
// (src/lib/digest/flex.ts), so the two cannot drift apart.
const TODAY = [
  { title: "房租繳納", due: "12/15（二）", symbol: "⏰", status: "今天到期" },
  { title: "洗牙", due: "12/29（二）", symbol: "⏰", status: "14 天後到期" },
] as const;

const UPCOMING = [
  { title: "冷氣濾網清潔", due: "12/17（四）", symbol: "📅", status: "正常" },
] as const;

export function DigestExample() {
  return (
    <figure className="flex w-full max-w-xs flex-col gap-3">
      <div className="rounded-2xl bg-secondary p-4">
        <p className="mb-3 rounded-lg bg-card px-3 py-2 text-sm">
          <span className="block text-xs text-muted-foreground">
            鎖定畫面的通知
          </span>
          <span data-testid="notification">今天有 2 件提醒・12/15（二）</span>
        </p>
        <div
          data-testid="card"
          className="flex flex-col gap-4 rounded-2xl bg-card p-4"
        >
          <div>
            <p className="text-xs text-muted-foreground">超越初級大人</p>
            <p className="text-lg font-semibold">12/15（二）的提醒</p>
          </div>
          <Items title="今日提醒事項" items={TODAY} />
          <Items title="接下來 3 天內到期" items={UPCOMING} />
          {/* A picture of a button, not one to press. */}
          <p className="rounded-lg bg-foreground py-2 text-center text-sm font-semibold text-background">
            打開儀表板
          </p>
        </div>
      </div>
      <figcaption className="text-center text-sm text-muted-foreground">
        示意圖，提醒內容是虛構的
      </figcaption>
    </figure>
  );
}

function Items({
  title,
  items,
}: {
  title: string;
  items: typeof TODAY | typeof UPCOMING;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="border-b pb-1 text-sm font-semibold">{title}</p>
      {items.map((item) => (
        <div key={item.title} className="text-sm">
          <p>{item.title}</p>
          <p className="text-xs">
            <span className="text-muted-foreground">到期日 {item.due}　</span>
            <span
              className={cn(
                "font-semibold",
                item.symbol === "⏰"
                  ? "text-status-due-soon"
                  : "text-status-normal",
              )}
            >
              {item.symbol} {item.status}
            </span>
          </p>
        </div>
      ))}
    </div>
  );
}
