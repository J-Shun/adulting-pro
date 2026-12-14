import { notFound as nextNotFound, redirect } from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  ApiError,
  apiHandler,
  notFound,
  parseWith,
  readJson,
  type ApiErrorBody,
} from "./http";

async function errorOf(response: Response) {
  return ((await response.json()) as ApiErrorBody).error;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("apiHandler", () => {
  it("passes a successful response through", async () => {
    const handler = apiHandler(async () => Response.json({ ok: true }));

    const response = await handler(new Request("http://test"), {});

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it("turns an ApiError into its status and error body", async () => {
    const handler = apiHandler(async () => {
      throw notFound();
    });

    const response = await handler(new Request("http://test"), {});

    expect(response.status).toBe(404);
    expect(await errorOf(response)).toEqual({
      code: "not_found",
      message: "找不到這個項目",
    });
  });

  it("hides unexpected errors behind a generic 500", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = apiHandler(async () => {
      throw new Error("connection string with a password");
    });

    const response = await handler(new Request("http://test"), {});

    expect(response.status).toBe(500);
    const error = await errorOf(response);
    expect(error.code).toBe("internal_error");
    expect(error.message).not.toContain("password");
    expect(log).toHaveBeenCalledOnce();
  });

  it("lets Next.js control-flow errors reach Next.js", async () => {
    const redirecting = apiHandler(async () => redirect("/auth"));
    const missing = apiHandler(async () => nextNotFound());

    await expect(
      redirecting(new Request("http://test"), {}),
    ).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT"),
    });
    await expect(missing(new Request("http://test"), {})).rejects.toMatchObject(
      { digest: expect.stringContaining("404") },
    );
  });
});

describe("parseWith", () => {
  const schema = z.strictObject({ title: z.string().min(1, "請輸入名稱") });

  it("returns the parsed value", () => {
    expect(parseWith(schema, { title: "洗牙" })).toEqual({ title: "洗牙" });
  });

  it("throws a 422 with field and form errors", () => {
    let thrown: unknown;
    try {
      parseWith(schema, { title: "", extra: 1 });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ApiError);
    const apiError = thrown as ApiError;
    expect(apiError.status).toBe(422);
    expect(apiError.code).toBe("validation_failed");
    expect(apiError.details.fieldErrors).toEqual({ title: ["請輸入名稱"] });
    expect(apiError.details.formErrors).toHaveLength(1);
  });
});

describe("readJson", () => {
  const post = (body?: string) =>
    new Request("http://test", { method: "POST", body });

  it("parses a JSON body", async () => {
    expect(await readJson(post('{"a":1}'))).toEqual({ a: 1 });
  });

  it("reads an empty body as {}", async () => {
    expect(await readJson(post())).toEqual({});
    expect(await readJson(post("  "))).toEqual({});
  });

  it("throws a 400 for a body that is not JSON", async () => {
    await expect(readJson(post("{oops"))).rejects.toMatchObject({
      status: 400,
      code: "invalid_json",
    });
  });
});
