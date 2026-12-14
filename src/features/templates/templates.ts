// Every template in src/content/templates. Safe to import on the client:
// templates are public content and hold no personal data.
import { loadContent } from "./load";
import { templateSchema, type Template } from "./schema";

// Picks up new files by itself. Both Turbopack and Vite (the tests) support
// import.meta.glob.
export const TEMPLATES: readonly Template[] = loadContent(
  templateSchema,
  import.meta.glob("../../content/templates/*.json", {
    eager: true,
    import: "default",
  }),
);

const byId = new Map(TEMPLATES.map((template) => [template.id, template]));

export function findTemplate(id: string): Template | undefined {
  return byId.get(id);
}
