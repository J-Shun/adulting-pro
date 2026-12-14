import { z } from "zod";

/**
 * Checks content files (path → parsed JSON, from import.meta.glob) and
 * returns them in path order. Throws with the path of the first bad file, so
 * a mistake stops the tests and the build instead of reaching users.
 *
 * A file is named after the id inside it. That also keeps ids unique.
 */
export function loadContent<Schema extends z.ZodType<{ id: string }>>(
  schema: Schema,
  files: Record<string, unknown>,
): z.output<Schema>[] {
  return Object.entries(files).map(([path, json]) => {
    const result = schema.safeParse(json);
    if (!result.success) {
      throw new Error(`${path}\n${z.prettifyError(result.error)}`);
    }
    if (!path.endsWith(`/${result.data.id}.json`)) {
      throw new Error(
        `${path}\nThe id "${result.data.id}" is not the file name`,
      );
    }
    return result.data;
  });
}
