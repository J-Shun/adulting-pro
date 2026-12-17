// How a LINE link attempt ended. /api/line/callback sends the browser to
// /settings?line=<code>; the settings page shows it once (UI spec 4.6).
// Codes only, never anything about the account. Client bundles load it.

export const lineLinkResults = [
  "linked",
  /** The user cancelled on LINE's consent page. */
  "cancelled",
  /** The 10-minute window passed, or the attempt began in another browser. */
  "expired",
  /** state, nonce or the ID token did not check out, or LINE failed. */
  "failed",
  /** This LINE account is already linked to another user. */
  "taken",
  /** LINE is not configured on this server. */
  "unavailable",
] as const;

export type LineLinkResult = (typeof lineLinkResults)[number];

export function isLineLinkResult(value: unknown): value is LineLinkResult {
  return (lineLinkResults as readonly unknown[]).includes(value);
}
