// Browser-side counterpart of ./http.ts: sends JSON to the Route Handlers and
// turns every failure into one ApiClientError, so the UI has a single type to
// handle whether the server said no or the network is down.
import type { ApiErrorBody, ApiErrorCode } from "./http";

/** The server's codes, plus the cases where no usable answer came back. */
export type ApiClientErrorCode = ApiErrorCode | "network" | "unexpected";

export class ApiClientError extends Error {
  override name = "ApiClientError";

  constructor(
    readonly code: ApiClientErrorCode,
    /** Plain-language text in Chinese, safe to show to the user. */
    message: string,
    readonly details: Pick<
      ApiErrorBody["error"],
      "fieldErrors" | "formErrors"
    > = {},
  ) {
    super(message);
  }
}

/** Whether sending the same request again could succeed. */
export function isRetryable(error: unknown): boolean {
  return (
    !(error instanceof ApiClientError) ||
    error.code === "network" ||
    error.code === "unexpected" ||
    error.code === "internal_error"
  );
}

/**
 * What to tell the user about a failed request: the problems with single
 * fields if there are any, or else the message as a whole.
 */
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiClientError)) {
    // A bug on our side. Log it, and still tell the user it did not work.
    console.error(error);
    return "發生未預期的錯誤，請再試一次";
  }
  const { fieldErrors = {}, formErrors = [] } = error.details;
  const problems = [...formErrors, ...Object.values(fieldErrors).flat()];
  return problems.join("；") || error.message;
}

interface ApiFetchInit {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

/**
 * Calls `path` and returns the JSON body, or undefined for an answer without
 * one (204: name the type `void`). The caller names the response type
 * (src/features/*\/types.ts); it is not checked at runtime, because client
 * and server ship from the same commit.
 */
export async function apiFetch<Result>(
  path: string,
  { method = "GET", body, signal }: ApiFetchInit = {},
): Promise<Result> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      signal,
      headers:
        body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    // A cancelled request is not a failure: let TanStack Query see it as is.
    if (signal?.aborted) throw error;
    throw new ApiClientError("network", "連線失敗，請確認網路後再試一次");
  }

  if (!response.ok) throw await errorFrom(response);
  if (response.status === 204) return undefined as Result;
  return (await response.json()) as Result;
}

async function errorFrom(response: Response): Promise<ApiClientError> {
  // A proxy or a crashed server can answer with HTML instead of our format.
  const body: Partial<ApiErrorBody> | null = await response
    .json()
    .catch(() => null);
  if (!body?.error) {
    return new ApiClientError("unexpected", "系統暫時無法回應，請稍後再試");
  }
  const { code, message, fieldErrors, formErrors } = body.error;
  return new ApiClientError(code, message, { fieldErrors, formErrors });
}
