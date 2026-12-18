/**
 * A LINE endpoint answered with an error, or could not be reached. Holds
 * the HTTP status (0 for a network failure) and LINE's own error text,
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

/**
 * How long LINE may take. While linking, the user is waiting on a blank
 * page; in the digest job, the other users' digests are waiting.
 */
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

/**
 * What LINE says went wrong, if it does: LINE Login answers with a short
 * code in `error`, the Messaging API with a sentence in `message`.
 */
export async function errorDetail(
  response: Response,
): Promise<string | undefined> {
  try {
    const body = (await response.json()) as {
      error?: unknown;
      message?: unknown;
    };
    const detail = body.error ?? body.message;
    return typeof detail === "string" ? detail : undefined;
  } catch {
    return undefined;
  }
}
