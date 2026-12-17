import { afterEach, describe, expect, it, vi } from "vitest";

import {
  addFriendUrl,
  lineHosts,
  lineLoginConfig,
  messagingAccessToken,
  messagingChannelSecret,
} from "./config";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("LINE config", () => {
  it("uses LINE's own hosts unless overridden", () => {
    vi.stubEnv("LINE_AUTH_BASE_URL", "");
    vi.stubEnv("LINE_API_BASE_URL", "");
    expect(lineHosts()).toEqual({
      auth: "https://access.line.me",
      api: "https://api.line.me",
    });

    vi.stubEnv("LINE_AUTH_BASE_URL", "http://localhost:3101");
    vi.stubEnv("LINE_API_BASE_URL", "http://localhost:3101");
    expect(lineHosts()).toEqual({
      auth: "http://localhost:3101",
      api: "http://localhost:3101",
    });
  });

  it("has no Login config until both values are set", () => {
    vi.stubEnv("LINE_LOGIN_CHANNEL_ID", "1234567890");
    vi.stubEnv("LINE_LOGIN_CHANNEL_SECRET", "");
    expect(lineLoginConfig()).toBeNull();

    vi.stubEnv("LINE_LOGIN_CHANNEL_SECRET", "secret");
    expect(lineLoginConfig()).toEqual({
      channelId: "1234567890",
      channelSecret: "secret",
    });
  });

  it("reads the Messaging API secret and token, empty meaning unset", () => {
    vi.stubEnv("LINE_MESSAGING_CHANNEL_SECRET", "");
    vi.stubEnv("LINE_MESSAGING_ACCESS_TOKEN", "");
    expect(messagingChannelSecret()).toBeNull();
    expect(messagingAccessToken()).toBeNull();

    vi.stubEnv("LINE_MESSAGING_CHANNEL_SECRET", "channel-secret");
    vi.stubEnv("LINE_MESSAGING_ACCESS_TOKEN", "access-token");
    expect(messagingChannelSecret()).toBe("channel-secret");
    expect(messagingAccessToken()).toBe("access-token");
  });

  it("builds the add-friend link from the Basic ID, with or without its @", () => {
    vi.stubEnv("LINE_OA_BASIC_ID", "");
    expect(addFriendUrl()).toBeNull();

    vi.stubEnv("LINE_OA_BASIC_ID", "@123abcde");
    expect(addFriendUrl()).toBe("https://line.me/R/ti/p/%40123abcde");

    vi.stubEnv("LINE_OA_BASIC_ID", " 123abcde ");
    expect(addFriendUrl()).toBe("https://line.me/R/ti/p/%40123abcde");
  });
});
