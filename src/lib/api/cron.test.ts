import { afterEach, describe, expect, it, vi } from "vitest";

import { requireCronSecret } from "./cron";
import { ApiError } from "./http";

const request = (authorization?: string) =>
  new Request("http://localhost/api/cron/digest", {
    headers: authorization === undefined ? undefined : { authorization },
  });

function statusOf(run: () => void): number | "passed" {
  try {
    run();
    return "passed";
  } catch (error) {
    if (error instanceof ApiError) return error.status;
    throw error;
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("requireCronSecret", () => {
  it("lets a request with the right bearer secret through", () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect(statusOf(() => requireCronSecret(request("Bearer s3cret")))).toBe(
      "passed",
    );
  });

  it("refuses a missing, wrong or differently formatted secret with a 401", () => {
    vi.stubEnv("CRON_SECRET", "s3cret");
    for (const header of [
      undefined,
      "",
      "Bearer wrong",
      "s3cret",
      "Basic s3cret",
    ]) {
      expect(statusOf(() => requireCronSecret(request(header)))).toBe(401);
    }
  });

  it("refuses everything when CRON_SECRET is not set", () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(statusOf(() => requireCronSecret(request("Bearer ")))).toBe(401);
    expect(statusOf(() => requireCronSecret(request("Bearer undefined")))).toBe(
      401,
    );
  });
});
