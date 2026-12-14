// @vitest-environment jsdom
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { mockApi } from "@/test/msw/server";

import { ApiClientError, apiFetch, isRetryable } from "./client";

const api = mockApi();

async function failureOf(promise: Promise<unknown>): Promise<ApiClientError> {
  const error = await promise.catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(ApiClientError);
  return error as ApiClientError;
}

describe("apiFetch", () => {
  it("sends the body as JSON and returns the JSON answer", async () => {
    api.use(
      http.post("/api/things", async ({ request }) =>
        HttpResponse.json({
          received: await request.json(),
          type: request.headers.get("content-type"),
        }),
      ),
    );

    await expect(
      apiFetch("/api/things", { method: "POST", body: { a: 1 } }),
    ).resolves.toEqual({ received: { a: 1 }, type: "application/json" });
  });

  it("returns nothing for an answer without a body", async () => {
    api.use(
      http.delete(
        "/api/things/1",
        () => new HttpResponse(null, { status: 204 }),
      ),
    );

    await expect(
      apiFetch<void>("/api/things/1", { method: "DELETE" }),
    ).resolves.toBeUndefined();
  });

  it("keeps the code, message and field errors of an API error", async () => {
    const fieldErrors = { title: ["請輸入名稱"] };
    api.use(
      http.post("/api/things", () =>
        HttpResponse.json(
          {
            error: {
              code: "validation_failed",
              message: "輸入內容有誤",
              fieldErrors,
              formErrors: [],
            },
          },
          { status: 422 },
        ),
      ),
    );

    const error = await failureOf(apiFetch("/api/things", { method: "POST" }));

    expect(error.code).toBe("validation_failed");
    expect(error.message).toBe("輸入內容有誤");
    expect(error.details.fieldErrors).toEqual(fieldErrors);
    expect(isRetryable(error)).toBe(false);
  });

  it("hides an error page that is not in our format", async () => {
    api.use(
      http.get("/api/things", () =>
        HttpResponse.html("<h1>Bad Gateway</h1>", { status: 502 }),
      ),
    );

    const error = await failureOf(apiFetch("/api/things"));

    expect(error.code).toBe("unexpected");
    expect(error.message).not.toContain("Gateway");
    expect(isRetryable(error)).toBe(true);
  });

  it("reports a failed connection as a network error", async () => {
    api.use(http.get("/api/things", () => HttpResponse.error()));

    const error = await failureOf(apiFetch("/api/things"));

    expect(error.code).toBe("network");
    expect(isRetryable(error)).toBe(true);
  });

  it("passes a cancelled request through unchanged", async () => {
    api.use(http.get("/api/things", () => HttpResponse.json({})));
    const controller = new AbortController();
    controller.abort();

    const error = await apiFetch("/api/things", {
      signal: controller.signal,
    }).catch((reason: unknown) => reason);

    expect(error).not.toBeInstanceOf(ApiClientError);
  });
});
