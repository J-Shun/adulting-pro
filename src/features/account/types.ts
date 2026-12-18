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

/**
 * The LINE link as the settings page shows it (UI spec 4.6). Never the LINE
 * user id. "not_friend": linked, but the Official Account was never added
 * or is blocked, so no digest is sent.
 */
export type LineLinkStatus =
  | { status: "unlinked" }
  | { status: "linked" | "not_friend"; linkedOn: CalendarDay };

/** GET and PATCH /api/me/settings: the account and notification settings. */
export interface SettingsResponse {
  /** The Google account's name and email. */
  name: string;
  email: string;
  digestPaused: boolean;
  line: LineLinkStatus;
  /** The Official Account's add-friend link, or null if not configured. */
  addFriendUrl: string | null;
  /** The latest digest by day, or null when none was ever recorded. */
  lastDigest: LastDigest | null;
}
