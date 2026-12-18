import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mockApi } from "@/test/msw/server";

import { isFriend } from "./messaging";

const api = mockApi();
const LINE_USER = "U0123456789abcdef0123456789abcdef";
const PROFILE_URL = `https://api.line.me/v2/bot/profile/${LINE_USER}`;

beforeEach(() => {
  vi.stubEnv("LINE_API_BASE_URL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("isFriend", () => {
  it("is true when the profile API answers, with the channel token", async () => {
    let authorization: string | null = null;
    api.use(
      http.get(PROFILE_URL, ({ request }) => {
        authorization = request.headers.get("authorization");
        return HttpResponse.json({ userId: LINE_USER, displayName: "王小明" });
      }),
    );

    await expect(isFriend(LINE_USER, "access-token")).resolves.toBe(true);
    expect(authorization).toBe("Bearer access-token");
  });

  it("is false on 404: not a friend, or blocked", async () => {
    api.use(
      http.get(PROFILE_URL, () =>
        HttpResponse.json({ message: "Not found" }, { status: 404 }),
      ),
    );

    await expect(isFriend(LINE_USER, "access-token")).resolves.toBe(false);
  });

  it("answers when the response is a copy whose other half nobody reads, as Next.js makes it", async () => {
    const [copy] = new Response("{}").body!.tee();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(copy));

    await expect(isFriend(LINE_USER, "access-token")).resolves.toBe(true);
    fetchSpy.mockRestore();
  });

  it("gives up on a LINE that never answers", async () => {
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockImplementation(() => AbortSignal.abort());

    await expect(isFriend(LINE_USER, "access-token")).rejects.toMatchObject({
      endpoint: "profile",
      status: 0,
    });
    expect(timeout).toHaveBeenCalledWith(10_000);
    timeout.mockRestore();
  });

  it("fails on any other error", async () => {
    api.use(
      http.get(PROFILE_URL, () =>
        HttpResponse.json(
          { message: "Authentication failed" },
          { status: 401 },
        ),
      ),
    );

    await expect(isFriend(LINE_USER, "bad-token")).rejects.toMatchObject({
      endpoint: "profile",
      status: 401,
    });
  });
});
