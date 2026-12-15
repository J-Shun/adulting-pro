// The seam between the digest job and the email provider. The job builds a
// DigestMessage and hands it to a DigestSender; the Resend + React Email
// sender plugs in here later, and tests pass a fake.
import type { CalendarDay, DigestNode, ItemStatus } from "@/lib/date";

/** A reminder as the email shows it: no note, no Vault data, nothing else. */
export interface DigestMessageItem {
  itemId: string;
  title: string;
  dueDate: CalendarDay;
  status: ItemStatus;
}

/** Everything one digest email contains (PRD 7, email structure). */
export interface DigestMessage {
  /** The user's Google account email: the only address a digest goes to. */
  to: string;
  digestDate: CalendarDay;
  /** Today's section: the items that hit a node, with that node. */
  today: (DigestMessageItem & { node: DigestNode })[];
  /** Items due in 1 to 3 days that are not in today's section. */
  upcoming: DigestMessageItem[];
}

export interface SendOptions {
  /**
   * The same for every attempt at one digest, so the provider sends a retry
   * of an email it already accepted only once.
   */
  idempotencyKey: string;
}

export interface SendResult {
  /**
   * The provider's id for the email, or null when the provider accepted it
   * without saying which one (an earlier attempt it had already accepted).
   */
  providerMessageId: string | null;
}

/**
 * Sends one digest. Throws when the email was not accepted: a
 * DigestSendError says whether trying again soon can help; any other error
 * (such as the network failing) counts as worth another try.
 */
export interface DigestSender {
  send(message: DigestMessage, options: SendOptions): Promise<SendResult>;
}

/** The provider idempotency key of a user's digest for a day. */
export function digestIdempotencyKey(
  userId: string,
  digestDate: CalendarDay,
): string {
  return `digest:${userId}:${digestDate}`;
}

/** The provider did not accept a digest. */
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

export class SenderNotConfiguredError extends DigestSendError {
  override name = "SenderNotConfiguredError";

  constructor() {
    super("No email sender is configured yet", false);
  }
}

/**
 * Stands in until the real email provider is wired up: every send fails, so
 * digests stay pending (and can still be sent later the same day) instead of
 * being marked as sent when nothing was.
 */
export const notConfiguredSender: DigestSender = {
  async send() {
    throw new SenderNotConfiguredError();
  },
};

/** The sender the cron routes use. */
export function getDigestSender(): DigestSender {
  return notConfiguredSender;
}
