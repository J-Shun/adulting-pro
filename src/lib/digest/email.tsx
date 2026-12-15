// Turns a DigestMessage into the email that is sent: subject, HTML and plain
// text. Built again on every attempt, from the message of that attempt.
import { render, toPlainText } from "react-email";

import { formatShortDate } from "@/lib/date-format";

import DailyDigestEmail from "../../../emails/daily-digest";
import type { DigestMessage } from "./sender";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

/**
 * "今天有 2 件提醒・12/15（二）｜超越初級大人". Only the count and the date:
 * a phone's notification shows the subject to anyone nearby.
 */
export function digestSubject(message: DigestMessage): string {
  const day = formatShortDate(message.digestDate, message.digestDate);
  return `今天有 ${message.today.length} 件提醒・${day}｜超越初級大人`;
}

export async function renderDigestEmail(
  message: DigestMessage,
  appUrl: string,
): Promise<RenderedEmail> {
  const html = await render(
    <DailyDigestEmail message={message} appUrl={appUrl} />,
  );
  return { subject: digestSubject(message), html, text: toPlainText(html) };
}
