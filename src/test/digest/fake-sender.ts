// Test double for DigestSender: records every send instead of pushing, and
// can be told to fail for one LINE account. The digest job sends for every user
// in the shared test database, so tests look only at their own LINE user id.
// Like LINE, it accepts a retry key once: a later send with a key
// it already accepted is answered with the same id and not sent again.
import {
  DigestSendError,
  type DigestMessage,
  type DigestSender,
  type SendOptions,
} from "@/lib/digest/sender";

export interface SentDigest {
  message: DigestMessage;
  retryKey: string;
}

interface Failure {
  /** Whether the failure says a retry may help. */
  retryable: boolean;
  /** How many more sends fail; Infinity until `recover`. */
  remaining: number;
}

export function fakeSender({
  onAttempt,
}: {
  /**
   * Called as each attempt starts, before it fails or succeeds: tests
   * advance a fake clock here to make every attempt take time, as a LINE
   * request that times out does.
   */
  onAttempt?: () => void;
} = {}) {
  const sent: SentDigest[] = [];
  /** Every attempt, sent or not, with the key it used. */
  const attempts: SentDigest[] = [];
  const failing = new Map<string, Failure>();
  /** Message ids of the keys already accepted. */
  const acceptedKeys = new Map<string, string>();

  const sender: DigestSender = {
    async send(message: DigestMessage, { retryKey }: SendOptions) {
      attempts.push({ message, retryKey });
      onAttempt?.();
      const failure = failing.get(message.to);
      if (failure && failure.remaining > 0) {
        failure.remaining -= 1;
        throw new DigestSendError(
          "fake provider rejected the message",
          failure.retryable,
        );
      }
      const earlier = acceptedKeys.get(retryKey);
      if (earlier !== undefined) return { providerMessageId: earlier };
      sent.push({ message, retryKey });
      const providerMessageId = `fake-${sent.length}`;
      acceptedKeys.set(retryKey, providerMessageId);
      return { providerMessageId };
    },
  };

  return {
    sender,
    /** The digests sent to `lineUserId`, in order. */
    sentTo: (lineUserId: string) =>
      sent.filter(({ message }) => message.to === lineUserId),
    /** Every attempt to send to `lineUserId`, including failed ones. */
    attemptsTo: (lineUserId: string) =>
      attempts.filter(({ message }) => message.to === lineUserId),
    /**
     * Makes sends to `lineUserId` fail: the next `times` sends, or all of them
     * until `recover(lineUserId)`. Failures are worth retrying unless
     * `retryable` is false.
     */
    failFor: (
      lineUserId: string,
      { times = Infinity, retryable = true } = {},
    ) => failing.set(lineUserId, { remaining: times, retryable }),
    recover: (lineUserId: string) => failing.delete(lineUserId),
  };
}

/** A Clock that stands still until the test moves it forward. */
export function fakeClock(start = 0) {
  let now = start;
  return {
    clock: () => now,
    advance: (ms: number) => {
      now += ms;
    },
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
