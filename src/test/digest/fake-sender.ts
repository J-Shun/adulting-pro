// Test double for DigestSender: records every send instead of emailing, and
// can be told to fail for one address. The digest job sends for every user
// in the shared test database, so tests look only at their own address.
// Like Resend, it accepts an idempotency key once: a later send with a key
// it already accepted is answered with the same id and not sent again.
import {
  DigestSendError,
  type DigestMessage,
  type DigestSender,
  type SendOptions,
} from "@/lib/digest/sender";

export interface SentDigest {
  message: DigestMessage;
  idempotencyKey: string;
}

interface Failure {
  /** Whether the failure says a retry may help. */
  retryable: boolean;
  /** How many more sends fail; Infinity until `recover`. */
  remaining: number;
}

export function fakeSender() {
  const sent: SentDigest[] = [];
  /** Every attempt, sent or not, with the key it used. */
  const attempts: SentDigest[] = [];
  const failing = new Map<string, Failure>();
  /** Provider ids of the keys already accepted. */
  const acceptedKeys = new Map<string, string>();

  const sender: DigestSender = {
    async send(message: DigestMessage, { idempotencyKey }: SendOptions) {
      attempts.push({ message, idempotencyKey });
      const failure = failing.get(message.to);
      if (failure && failure.remaining > 0) {
        failure.remaining -= 1;
        throw new DigestSendError(
          "fake provider rejected the email",
          failure.retryable,
        );
      }
      const earlier = acceptedKeys.get(idempotencyKey);
      if (earlier !== undefined) return { providerMessageId: earlier };
      sent.push({ message, idempotencyKey });
      const providerMessageId = `fake-${sent.length}`;
      acceptedKeys.set(idempotencyKey, providerMessageId);
      return { providerMessageId };
    },
  };

  return {
    sender,
    /** The digests sent to `email`, in order. */
    sentTo: (email: string) =>
      sent.filter(({ message }) => message.to === email),
    /** Every attempt to send to `email`, including failed ones. */
    attemptsTo: (email: string) =>
      attempts.filter(({ message }) => message.to === email),
    /**
     * Makes sends to `email` fail: the next `times` sends, or all of them
     * until `recover(email)`. Failures are worth retrying unless
     * `retryable` is false.
     */
    failFor: (email: string, { times = Infinity, retryable = true } = {}) =>
      failing.set(email, { remaining: times, retryable }),
    recover: (email: string) => failing.delete(email),
  };
}

/** A Sleep that returns at once and remembers how long it was asked to wait. */
export function fakeSleep() {
  const waits: number[] = [];
  return {
    sleep: async (ms: number) => {
      waits.push(ms);
    },
    waits,
  };
}
