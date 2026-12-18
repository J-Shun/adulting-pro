// LINE settings from the environment, read on each use (never at import),
// so a build or a page that does not use LINE never needs them.
//
// Two channels under one provider (PRD 7.1): LINE Login links the account,
// the Messaging API channel (the Official Account) checks friendship and
// signs webhooks. Being under one provider gives both the same user id.
import "server-only";

/** The two LINE hosts. Only the E2E tests point them at a fake LINE. */
export function lineHosts(): { auth: string; api: string } {
  return {
    auth: process.env.LINE_AUTH_BASE_URL || "https://access.line.me",
    api: process.env.LINE_API_BASE_URL || "https://api.line.me",
  };
}

export interface LineLoginConfig {
  channelId: string;
  channelSecret: string;
}

/** The LINE Login channel, or null when either value is missing. */
export function lineLoginConfig(): LineLoginConfig | null {
  const channelId = process.env.LINE_LOGIN_CHANNEL_ID;
  const channelSecret = process.env.LINE_LOGIN_CHANNEL_SECRET;
  if (!channelId || !channelSecret) return null;
  return { channelId, channelSecret };
}

/** The Messaging API channel secret, which signs webhook requests. */
export function messagingChannelSecret(): string | null {
  return process.env.LINE_MESSAGING_CHANNEL_SECRET || null;
}

/** The Messaging API channel access token (long-lived). */
export function messagingAccessToken(): string | null {
  return process.env.LINE_MESSAGING_ACCESS_TOKEN || null;
}

/**
 * The Official Account's "add friend" link, or null without a Basic ID.
 * LINE_OA_BASIC_ID is written as LINE shows it, with the "@"; a value
 * without one still works.
 */
export function addFriendUrl(): string | null {
  const basicId = process.env.LINE_OA_BASIC_ID?.trim();
  if (!basicId) return null;
  const id = basicId.startsWith("@") ? basicId : `@${basicId}`;
  return `https://line.me/R/ti/p/${encodeURIComponent(id)}`;
}
