import { describe, expect, it, vi } from "vitest";

import { ApiClientError } from "./api/client";
import { createQueryClient } from "./query-client";

const signedOut = new ApiClientError("unauthorized", "請先登入");

describe("createQueryClient", () => {
  it("reports a 401 from a query once, without retrying", async () => {
    const onSignedOut = vi.fn();
    const queryFn = vi.fn().mockRejectedValue(signedOut);
    const client = createQueryClient(onSignedOut);

    await expect(
      client.fetchQuery({ queryKey: ["x"], queryFn, retryDelay: 0 }),
    ).rejects.toBe(signedOut);

    expect(onSignedOut).toHaveBeenCalledOnce();
    expect(queryFn).toHaveBeenCalledOnce();
  });

  it("reports a 401 from a mutation", async () => {
    const onSignedOut = vi.fn();
    const client = createQueryClient(onSignedOut);
    const mutation = client.getMutationCache().build(client, {
      mutationFn: () => Promise.reject(signedOut),
    });

    await expect(mutation.execute(undefined)).rejects.toBe(signedOut);

    expect(onSignedOut).toHaveBeenCalledOnce();
  });

  it("leaves other errors to the component", async () => {
    const onSignedOut = vi.fn();
    const client = createQueryClient(onSignedOut);

    await expect(
      client.fetchQuery({
        queryKey: ["x"],
        queryFn: () =>
          Promise.reject(new ApiClientError("not_found", "找不到這個項目")),
      }),
    ).rejects.toThrow("找不到這個項目");

    expect(onSignedOut).not.toHaveBeenCalled();
  });
});
