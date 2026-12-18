// The seam between the digest job and LINE. The job builds a DigestMessage
// and hands it to a DigestSender: the LINE sender (line-sender.ts) in
// production, a fake in tests.
import type { CalendarDay, DigestNode, ItemStatus } from "@/lib/date";

/** A reminder as the digest shows it: no note, nothing else. */
export interface DigestMessageItem {
  itemId: string;
  title: string;
  dueDate: CalendarDay;
  status: ItemStatus;
}

/** Everything one digest contains (PRD 7.4). */
export interface DigestMessage {
  /** The LINE user id the owner linked: the only place a digest goes to. */
  to: string;
  digestDate: CalendarDay;
  /** Today's section: the items that hit a node, with that node. */
  today: (DigestMessageItem & { node: DigestNode })[];
  /** Items due in 1 to 3 days that are not in today's section. */
  upcoming: DigestMessageItem[];
}

export interface SendOptions {
  /**
   * The digest's own retry_key, the same for every attempt at it, so LINE
   * delivers a digest it already accepted only once.
   */
  retryKey: string;
}

export interface SendResult {
  /** LINE's id for the message, or null when LINE did not say. */
  providerMessageId: string | null;
}

/**
 * Sends one digest. Throws when it was not accepted: a DigestSendError says
 * whether trying again soon can help; any other error counts as worth
 * another try.
 */
export interface DigestSender {
  send(message: DigestMessage, options: SendOptions): Promise<SendResult>;
}

/** LINE did not accept a digest. */
export class DigestSendError extends Error {
  override name = "DigestSendError";

  constructor(
    message: string,
    /** Whether the same request may succeed in a few seconds. */
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

/** Whether sending again soon can help after `error`. */
export function isRetryable(error: unknown): boolean {
  return error instanceof DigestSendError ? error.retryable : true;
}

/**
 * The Official Account's monthly messages are used up: no digest at all can
 * be sent until LINE resets them, so the run stops sending (PRD 7.5).
 */
export class QuotaExceededError extends DigestSendError {
  override name = "QuotaExceededError";

  constructor(message: string) {
    super(message, false);
  }
}

export class SenderNotConfiguredError extends DigestSendError {
  override name = "SenderNotConfiguredError";

  constructor() {
    super("LINE push is not configured", false);
  }
}

/**
 * Used while LINE is not configured (such as locally without a channel
 * access token): every send fails, so digests stay pending (and can still
 * be sent later the same day) instead of being marked as sent when nothing
 * was.
 */
export const notConfiguredSender: DigestSender = {
  async send() {
    throw new SenderNotConfiguredError();
  },
};
