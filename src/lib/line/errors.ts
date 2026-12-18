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

/** How long LINE may take. The user is waiting on a blank page meanwhile. */
const TIMEOUT_MS = 10_000;

/**
 * Calls fetch and reads the whole body, turning a network failure or a
 * timeout into a LineApiError.
 *
 * The body is always read here, never cancelled: Next.js wraps fetch and
 * keeps a copy of a GET response, and cancel() on one copy waits until the
 * other is cancelled too, which may never happen.
 */
export async function lineFetch(
  endpoint: string,
  url: string,
  init: RequestInit,
): Promise<Response> {
  try {
    const response = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await response.text();
    return new Response(body || null, { status: response.status });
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
