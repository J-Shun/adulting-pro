import { describe, expect, it } from "vitest";

import { OAUTH_TOKEN_FIELDS, withoutOAuthTokens } from "./auth-tokens";

describe("withoutOAuthTokens", () => {
  it("sets every token field to null and keeps the rest", () => {
    const expires = new Date("2026-12-16T00:00:00Z");
    const account = {
      providerId: "google",
      accountId: "google-sub",
      userId: "user-id",
      scope: "openid,email,profile",
      accessToken: "access",
      refreshToken: "refresh",
      idToken: "id",
      accessTokenExpiresAt: expires,
      refreshTokenExpiresAt: expires,
    };

    expect(withoutOAuthTokens(account)).toEqual({
      providerId: "google",
      accountId: "google-sub",
      userId: "user-id",
      scope: "openid,email,profile",
      accessToken: null,
      refreshToken: null,
      idToken: null,
      accessTokenExpiresAt: null,
      refreshTokenExpiresAt: null,
    });
  });

  it("adds the token fields as null when the update leaves them out", () => {
    // A later sign-in without a refresh token must still clear an old one.
    const cleared = withoutOAuthTokens({ providerId: "google" });

    for (const field of OAUTH_TOKEN_FIELDS) {
      expect(cleared[field]).toBeNull();
    }
  });
});
