// Google hands Better Auth an access token, a refresh token and an ID token
// at every sign-in. The app only needs Google to say who is signing in: it
// never calls a Google API, so it keeps none of them (PRD 11, data
// minimization). Better Auth writes them to the `account` table in three
// places (new account, account linked to an existing user, sign-in to an
// existing account); all three go through the account create/update hooks in
// ./auth.ts, which call this.
//
// Nothing the app uses reads them. Sign-out passes the ID token only to
// providers with an end-session URL, and Google has none; sessions, account
// linking and the account deletion re-check do not read the account table's
// tokens. Only Better Auth's getAccessToken, refreshToken and accountInfo
// endpoints would, and the app calls none of them.
//
// `account.encryptOAuthTokens` is not enough: in Better Auth 1.7.30 it leaves
// the ID token, which carries the name, email and avatar URL, in plain text.

/** The account columns that hold Google tokens or describe them. */
export const OAUTH_TOKEN_FIELDS = [
  "accessToken",
  "refreshToken",
  "idToken",
  "accessTokenExpiresAt",
  "refreshTokenExpiresAt",
] as const;

type TokenFields = Record<(typeof OAUTH_TOKEN_FIELDS)[number], null>;

/**
 * The account row Better Auth is about to write, with every token field set
 * to null. Setting them, rather than leaving them out, also clears tokens an
 * older row still holds when that account signs in again.
 */
export function withoutOAuthTokens<T extends object>(
  account: T,
): T & TokenFields {
  return {
    ...account,
    accessToken: null,
    refreshToken: null,
    idToken: null,
    accessTokenExpiresAt: null,
    refreshTokenExpiresAt: null,
  };
}
