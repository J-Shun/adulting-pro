// Helpers to call Route Handlers directly in tests, without a server.
import type { ApiErrorBody } from "@/lib/api/http";

/**
 * A request to `path`. `body` is sent as JSON; pass a string to send it as
 * is (for example, malformed JSON).
 */
export function apiRequest(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Request {
  const { method = "GET", body } = init;
  return new Request(`http://localhost${path}`, {
    method,
    headers:
      body === undefined ? undefined : { "content-type": "application/json" },
    body:
      body === undefined || typeof body === "string"
        ? body
        : JSON.stringify(body),
  });
}

/** The second argument Next.js passes to a dynamic Route Handler. */
export function routeContext<Params>(params: Params) {
  return { params: Promise.resolve(params) };
}

/** The JSON body of a response, typed by the caller. */
export async function bodyOf<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

/** The `error` part of an error response. */
export async function errorOf(
  response: Response,
): Promise<ApiErrorBody["error"]> {
  return (await bodyOf<ApiErrorBody>(response)).error;
}
