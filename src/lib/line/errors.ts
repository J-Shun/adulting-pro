/**
 * A LINE endpoint answered with an error, or could not be reached. Holds
 * the HTTP status (0 for a network failure) and LINE's short error code,
 * never a token or a request body.
 */
export class LineApiError extends Error {
  constructor(
    readonly endpoint: string,
    readonly status: number,
    readonly detail?: string,
  ) {
    super(
      `LINE ${endpoint} failed: ${status === 0 ? "network error" : status}` +
        (detail ? ` (${detail})` : ""),
    );
    this.name = "LineApiError";
  }
}

/** Calls fetch, turning a network failure into a LineApiError. */
export async function lineFetch(
  endpoint: string,
  url: string,
  init: RequestInit,
): Promise<Response> {
  try {
    return await fetch(url, { ...init, cache: "no-store" });
  } catch {
    throw new LineApiError(endpoint, 0);
  }
}

/** LINE's error code from an error response, if it sent one. */
export async function errorDetail(
  response: Response,
): Promise<string | undefined> {
  try {
    const body = (await response.json()) as { error?: unknown };
    return typeof body.error === "string" ? body.error : undefined;
  } catch {
    return undefined;
  }
}
