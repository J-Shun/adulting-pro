import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mockApi } from "@/test/msw/server";

import { isFriend, pushMessage } from "./messaging";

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

describe("pushMessage", () => {
  const PUSH_URL = "https://api.line.me/v2/bot/message/push";
  const RETRY_KEY = "2f9c1a4e-0000-4000-8000-000000000001";
  const push = () =>
    pushMessage({
      to: LINE_USER,
      message: { type: "text", text: "hi" },
      retryKey: RETRY_KEY,
      accessToken: "access-token",
    });

  it("posts the message to the user with the channel token and the retry key", async () => {
    let seen: { headers: Headers; body: unknown } | undefined;
    api.use(
      http.post(PUSH_URL, async ({ request }) => {
        seen = { headers: request.headers, body: await request.json() };
        return HttpResponse.json({
          sentMessages: [{ id: "461230966842064897" }],
        });
      }),
    );

    await expect(push()).resolves.toBe("461230966842064897");
    expect(seen!.headers.get("authorization")).toBe("Bearer access-token");
    expect(seen!.headers.get("x-line-retry-key")).toBe(RETRY_KEY);
    expect(seen!.body).toEqual({
      to: LINE_USER,
      messages: [{ type: "text", text: "hi" }],
    });
  });

  it("counts 409 as sent, with the id of the message LINE accepted before", async () => {
    api.use(
      http.post(PUSH_URL, () =>
        HttpResponse.json(
          {
            message: "The retry key is already accepted",
            sentMessages: [{ id: "earlier" }],
          },
          { status: 409 },
        ),
      ),
    );

    await expect(push()).resolves.toBe("earlier");
  });

  it.each(["", "{}", '{"sentMessages":[]}', "not json"])(
    "is sent without an id when the answer is %j",
    async (body) => {
      api.use(http.post(PUSH_URL, () => new HttpResponse(body)));

      await expect(push()).resolves.toBeNull();
    },
  );

  it("fails with LINE's message on any other error", async () => {
    api.use(
      http.post(PUSH_URL, () =>
        HttpResponse.json(
          { message: "You have reached your monthly limit." },
          { status: 429 },
        ),
      ),
    );

    await expect(push()).rejects.toMatchObject({
      endpoint: "push",
      status: 429,
      detail: "You have reached your monthly limit.",
    });
  });
});
