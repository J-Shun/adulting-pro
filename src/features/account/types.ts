// Response shapes of the /api/me API, shared by the Route Handlers and the
// client. Type-only: nothing here reaches a bundle.
import type { CalendarDay } from "@/lib/date";

/**
 * GET /api/me/digest-alert: whether today's digest email could not be sent.
 * Only the day, never the provider's error.
 */
export interface DigestAlertResponse {
  /** Today, when today's digest is marked failed; otherwise null. */
  failedDigestDate: CalendarDay | null;
}
