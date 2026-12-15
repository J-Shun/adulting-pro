// Response shapes of the /api/me API, shared by the Route Handlers and the
// client. Type-only: nothing here reaches a bundle.
import type { digestStatus } from "@/db/schema";
import type { CalendarDay } from "@/lib/date";

/**
 * GET /api/me/digest-alert: whether today's digest email could not be sent.
 * Only the day, never the provider's error.
 */
export interface DigestAlertResponse {
  /** Today, when today's digest is marked failed; otherwise null. */
  failedDigestDate: CalendarDay | null;
}

export type DigestStatus = (typeof digestStatus.enumValues)[number];

/** The user's latest digest: its day and how it ended, nothing else. */
export interface LastDigest {
  date: CalendarDay;
  status: DigestStatus;
}

/** GET and PATCH /api/me/settings: the account and notification settings. */
export interface SettingsResponse {
  /** The Google account's name and email; digests go only to this email. */
  name: string;
  email: string;
  /** N for items without their own lead days. */
  leadDaysDefault: number;
  emailPaused: boolean;
  /** The latest digest by day, or null when none was ever recorded. */
  lastDigest: LastDigest | null;
}
