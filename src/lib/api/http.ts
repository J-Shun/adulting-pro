// Shared plumbing for the Route Handlers under src/app/api: one error body
// format, JSON body parsing and Zod validation that fail with the right
// status. Handlers throw ApiError; apiHandler turns it into a response.
import "server-only";

import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

export type ApiErrorCode =
  | "invalid_json"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "validation_failed"
  | "internal_error";

/** The body of every error response. */
export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    // Only on validation_failed: messages per field, for the form, and
    // messages about the body as a whole (such as an unknown key).
    fieldErrors?: Record<string, string[]>;
    formErrors?: string[];
  };
}

const STATUS: Record<ApiErrorCode, number> = {
  invalid_json: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  validation_failed: 422,
  internal_error: 500,
};

export class ApiError extends Error {
  override name = "ApiError";

  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly details: Pick<
      ApiErrorBody["error"],
      "fieldErrors" | "formErrors"
    > = {},
  ) {
    super(message);
  }

  get status(): number {
    return STATUS[this.code];
  }

  toResponse(): Response {
    const body: ApiErrorBody = {
      error: { code: this.code, message: this.message, ...this.details },
    };
    return Response.json(body, { status: this.status });
  }
}

/**
 * Wraps a Route Handler so a thrown ApiError becomes its error response and
 * anything else becomes a generic 500 (logged, never sent to the client).
 */
export function apiHandler<Context>(
  handler: (request: Request, context: Context) => Promise<Response>,
): (request: Request, context: Context) => Promise<Response> {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      // Next.js signals redirect(), notFound() and "this route is dynamic"
      // during prerendering by throwing. Those must reach Next.js.
      unstable_rethrow(error);
      if (error instanceof ApiError) return error.toResponse();
      console.error(error);
      return new ApiError("internal_error", "伺服器發生錯誤").toResponse();
    }
  };
}

/** Checks `input` against `schema`, or throws a 422 with the Zod messages. */
export function parseWith<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
): z.output<Schema> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const { fieldErrors, formErrors } = z.flattenError(result.error);
  throw new ApiError("validation_failed", "輸入內容有誤", {
    fieldErrors: fieldErrors as Record<string, string[]>,
    formErrors,
  });
}

/**
 * The request body as JSON. An empty body reads as `{}`, so actions with
 * only optional fields (such as completing with today's date) need no body.
 * Throws a 400 when the body is not valid JSON.
 */
export async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.trim() === "") return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError("invalid_json", "請求內容不是有效的 JSON");
  }
}

/** The 404 for a missing item, someone else's item and a malformed id. */
export function notFound(): ApiError {
  return new ApiError("not_found", "找不到這個項目");
}
