// Test double for DigestSender: records every send instead of emailing, and
// can be told to fail for one address. The digest job sends for every user
// in the shared test database, so tests look only at their own address.
import type {
  DigestMessage,
  DigestSender,
  SendOptions,
} from "@/lib/digest/sender";

export interface SentDigest {
  message: DigestMessage;
  idempotencyKey: string;
}

export function fakeSender() {
  const sent: SentDigest[] = [];
  const failing = new Set<string>();

  const sender: DigestSender = {
    async send(message: DigestMessage, { idempotencyKey }: SendOptions) {
      if (failing.has(message.to)) {
        throw new Error(`fake provider rejected the email`);
      }
      sent.push({ message, idempotencyKey });
      return { providerMessageId: `fake-${sent.length}` };
    },
  };

  return {
    sender,
    /** The digests sent to `email`, in order. */
    sentTo: (email: string) =>
      sent.filter(({ message }) => message.to === email),
    /** Makes every send to `email` fail until `recover(email)`. */
    failFor: (email: string) => failing.add(email),
    recover: (email: string) => failing.delete(email),
  };
}
