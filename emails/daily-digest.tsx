// The daily digest email (PRD 7). It shows only what DigestMessage carries:
// names, due dates and statuses, never notes or Life Vault data. Preview it
// with `pnpm email:dev`; src/lib/digest/email.tsx renders it for sending.
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "react-email";

import { statusLabel } from "@/features/reminders/labels";
import type { ItemStatus } from "@/lib/date";
import { formatShortDate } from "@/lib/date-format";
import type { DigestMessage, DigestMessageItem } from "@/lib/digest/sender";

export interface DailyDigestEmailProps {
  message: DigestMessage;
  /** Where the site lives, such as https://example.com (APP_URL). */
  appUrl: string;
}

/**
 * Status colors from the app's badges (globals.css), as hex: many email
 * clients do not understand oklch. The symbol and the words carry the
 * meaning, so the status never depends on color alone.
 */
const STATUS_STYLES: Partial<
  Record<ItemStatus["status"], { symbol: string; color: string; bg: string }>
> = {
  overdue: { symbol: "⚠", color: "#9c3917", bg: "#ffe8dc" },
  due_soon: { symbol: "⏰", color: "#7b5100", bg: "#fff1c8" },
  normal: { symbol: "📅", color: "#00635f", bg: "#def6f4" },
};

/** Any other status cannot reach an email; shown plainly just in case. */
const FALLBACK_STYLE = { symbol: "•", color: "#525252", bg: "#f5f5f5" };

export function siteUrl(appUrl: string, path: string): string {
  return new URL(path, appUrl).toString();
}

export default function DailyDigestEmail({
  message,
  appUrl,
}: DailyDigestEmailProps) {
  const day = formatShortDate(message.digestDate, message.digestDate);
  const dashboardUrl = siteUrl(appUrl, "/dashboard");

  return (
    <Html lang="zh-Hant-TW">
      <Head />
      <Preview>{`今天有 ${message.today.length} 件提醒`}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Text style={styles.brand}>超越初級大人</Text>
          <Heading as="h1" style={styles.h1}>
            {day}的提醒
          </Heading>

          <Section>
            <Heading as="h2" style={styles.h2}>
              今日提醒事項
            </Heading>
            {message.today.map((item) => (
              <ItemRow
                key={item.itemId}
                item={item}
                digestDate={message.digestDate}
                href={dashboardUrl}
              />
            ))}
          </Section>

          {message.upcoming.length > 0 && (
            <Section>
              <Heading as="h2" style={styles.h2}>
                接下來 3 天內到期
              </Heading>
              {message.upcoming.map((item) => (
                <ItemRow
                  key={item.itemId}
                  item={item}
                  digestDate={message.digestDate}
                  href={dashboardUrl}
                />
              ))}
            </Section>
          )}

          <Section style={styles.actions}>
            <Button href={dashboardUrl} style={styles.button}>
              打開提醒
            </Button>
          </Section>

          <Hr style={styles.hr} />
          <Text style={styles.footer}>
            這封信寄到你登入用的 Google
            信箱，每天最多一封。不想收到某個提醒的信，可以在站內編輯它，關閉「Email
            通知」。
          </Text>
          <Text style={styles.footer}>
            <Link href={siteUrl(appUrl, "/about")} style={styles.footerLink}>
              產品用途與資料使用原則
            </Link>
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

function ItemRow({
  item,
  digestDate,
  href,
}: {
  item: DigestMessageItem;
  digestDate: DigestMessage["digestDate"];
  href: string;
}) {
  const style = STATUS_STYLES[item.status.status] ?? FALLBACK_STYLE;
  return (
    <Section style={styles.item}>
      <Text style={styles.itemTitle}>
        <Link href={href} style={styles.itemLink}>
          {item.title}
        </Link>
      </Text>
      <Text style={styles.itemMeta}>
        到期日 {formatShortDate(item.dueDate, digestDate)}
        {"　"}
        <span
          style={{
            ...styles.badge,
            color: style.color,
            backgroundColor: style.bg,
          }}
        >
          <span aria-hidden="true">{style.symbol}</span>{" "}
          {statusLabel(item.status)}
        </span>
      </Text>
    </Section>
  );
}

DailyDigestEmail.PreviewProps = {
  appUrl: "http://localhost:3000",
  message: {
    to: "you@example.com",
    digestDate: "2026-12-15",
    today: [
      {
        itemId: "preview-1",
        title: "繳房租",
        dueDate: "2026-12-14",
        status: { status: "overdue", daysOverdue: 1 },
        node: "overdue_1",
      },
      {
        itemId: "preview-2",
        title: "汽車定期保養",
        dueDate: "2026-12-15",
        status: { status: "due_soon", daysLeft: 0 },
        node: "due",
      },
      {
        itemId: "preview-3",
        title: "護照換發",
        dueDate: "2027-06-13",
        status: { status: "due_soon", daysLeft: 180 },
        node: "lead",
      },
    ],
    upcoming: [
      {
        itemId: "preview-4",
        title: "換冷氣濾網",
        dueDate: "2026-12-17",
        status: { status: "due_soon", daysLeft: 2 },
      },
    ],
  },
} satisfies DailyDigestEmailProps;

const font =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';

const styles = {
  body: { backgroundColor: "#f5f5f5", fontFamily: font, margin: 0 },
  container: {
    backgroundColor: "#ffffff",
    margin: "24px auto",
    maxWidth: "560px",
    padding: "24px",
    borderRadius: "8px",
  },
  brand: { color: "#525252", fontSize: "14px", margin: 0 },
  h1: { color: "#171717", fontSize: "22px", margin: "4px 0 16px" },
  h2: { color: "#171717", fontSize: "17px", margin: "24px 0 8px" },
  item: { borderTop: "1px solid #e5e5e5", padding: "8px 0" },
  itemTitle: { fontSize: "16px", margin: "0 0 4px" },
  itemLink: { color: "#171717", textDecoration: "underline" },
  itemMeta: { color: "#404040", fontSize: "14px", margin: 0 },
  badge: {
    borderRadius: "999px",
    display: "inline-block",
    fontSize: "13px",
    fontWeight: 600,
    padding: "1px 8px",
    whiteSpace: "nowrap",
  },
  actions: { margin: "24px 0 8px" },
  button: {
    backgroundColor: "#171717",
    borderRadius: "6px",
    color: "#ffffff",
    fontSize: "15px",
    padding: "10px 18px",
  },
  hr: { borderColor: "#e5e5e5", margin: "24px 0 12px" },
  footer: { color: "#525252", fontSize: "13px", margin: "0 0 8px" },
  footerLink: { color: "#525252", textDecoration: "underline" },
} as const;
