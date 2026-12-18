// Turns a DigestMessage into the LINE message that is pushed: one Flex
// card and its altText (PRD 7.4). Pure: the same message gives the same
// card, so every attempt within one run sends the same content.
import { statusLabel } from "@/features/reminders/labels";
import type { CalendarDay, ItemStatus } from "@/lib/date";
import { formatShortDate } from "@/lib/date-format";

import type { DigestMessage, DigestMessageItem } from "./sender";

/** How many items each section lists; the rest become "還有 N 項". */
export const MAX_SECTION_ITEMS = 10;

// Only the parts of LINE's Flex format that the card uses.
interface FlexSpan {
  type: "span";
  text: string;
  color?: string;
  weight?: "bold";
}

interface FlexText {
  type: "text";
  text?: string;
  contents?: FlexSpan[];
  size?: "sm" | "md" | "lg" | "xl";
  weight?: "bold";
  color?: string;
  wrap?: true;
}

interface FlexSeparator {
  type: "separator";
}

interface FlexButton {
  type: "button";
  style: "primary";
  color: string;
  action: { type: "uri"; label: string; uri: string };
}

interface FlexBox {
  type: "box";
  layout: "vertical";
  spacing?: "xs" | "sm" | "md" | "xl";
  contents: (FlexBox | FlexText | FlexSeparator | FlexButton)[];
}

export interface FlexMessage {
  type: "flex";
  altText: string;
  contents: { type: "bubble"; body: FlexBox; footer: FlexBox };
}

const INK = "#171717";
const MUTED = "#525252";

/**
 * The status colors of the app's badges (globals.css) as hex, the only
 * format Flex takes. The symbol and the words carry the meaning, so the
 * status never depends on color alone.
 */
const STATUS_STYLES: Partial<
  Record<ItemStatus["status"], { symbol: string; color: string }>
> = {
  overdue: { symbol: "⚠", color: "#9c3917" },
  due_soon: { symbol: "⏰", color: "#7b5100" },
  normal: { symbol: "📅", color: "#00635f" },
};

/** Any other status cannot reach a digest; shown plainly just in case. */
const FALLBACK_STYLE = { symbol: "•", color: MUTED };

/**
 * "今天有 2 件提醒・12/15（二）": what the lock screen and the chat list
 * show. Only the count and the date, never an item's name.
 */
export function digestAltText(message: DigestMessage): string {
  const day = formatShortDate(message.digestDate, message.digestDate);
  return `今天有 ${message.today.length} 件提醒・${day}`;
}

/**
 * The dashboard's address. openExternalBrowser=1 makes LINE open the
 * phone's own browser: Google refuses sign-in inside LINE's.
 */
function dashboardUrl(appUrl: string): string {
  const url = new URL("/dashboard", appUrl);
  url.searchParams.set("openExternalBrowser", "1");
  return url.href;
}

export function digestFlexMessage(
  message: DigestMessage,
  appUrl: string,
): FlexMessage {
  const { digestDate, today, upcoming } = message;
  const day = formatShortDate(digestDate, digestDate);

  return {
    type: "flex",
    altText: digestAltText(message),
    contents: {
      type: "bubble",
      body: {
        type: "box",
        layout: "vertical",
        spacing: "xl",
        contents: [
          {
            type: "box",
            layout: "vertical",
            contents: [
              { type: "text", text: "超越初級大人", size: "sm", color: MUTED },
              {
                type: "text",
                text: `${day}的提醒`,
                size: "xl",
                weight: "bold",
                color: INK,
                wrap: true,
              },
            ],
          },
          section("今日提醒事項", today, digestDate),
          ...(upcoming.length > 0
            ? [section("接下來 3 天內到期", upcoming, digestDate)]
            : []),
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        contents: [
          {
            type: "button",
            style: "primary",
            color: INK,
            action: {
              type: "uri",
              label: "打開儀表板",
              uri: dashboardUrl(appUrl),
            },
          },
        ],
      },
    },
  };
}

function section(
  title: string,
  items: readonly DigestMessageItem[],
  digestDate: CalendarDay,
): FlexBox {
  const more = items.length - MAX_SECTION_ITEMS;
  return {
    type: "box",
    layout: "vertical",
    spacing: "md",
    contents: [
      { type: "text", text: title, size: "md", weight: "bold", color: INK },
      { type: "separator" },
      ...items
        .slice(0, MAX_SECTION_ITEMS)
        .map((item) => itemRow(item, digestDate)),
      ...(more > 0
        ? [
            {
              type: "text" as const,
              text: `還有 ${more} 項，請到網站查看`,
              size: "sm" as const,
              color: MUTED,
              wrap: true as const,
            },
          ]
        : []),
    ],
  };
}

function itemRow(item: DigestMessageItem, digestDate: CalendarDay): FlexBox {
  const style = STATUS_STYLES[item.status.status] ?? FALLBACK_STYLE;
  return {
    type: "box",
    layout: "vertical",
    spacing: "xs",
    contents: [
      { type: "text", text: item.title, size: "md", color: INK, wrap: true },
      {
        type: "text",
        size: "sm",
        wrap: true,
        contents: [
          {
            type: "span",
            text: `到期日 ${formatShortDate(item.dueDate, digestDate)}　`,
            color: MUTED,
          },
          {
            type: "span",
            text: `${style.symbol} ${statusLabel(item.status)}`,
            color: style.color,
            weight: "bold",
          },
        ],
      },
    ],
  };
}
