// Every handbook in src/content/emergency, in list order. Public content:
// safe to import anywhere. Test samples live in src/test/fixtures/emergency
// and are never picked up here.
import { loadHandbooks } from "./parse";
import type { Handbook } from "./schema";

// Picks up new files by itself. "?raw" reads each file as text: Vite (the
// tests) does it natively, Turbopack through the rule in next.config.ts.
export const HANDBOOKS: readonly Handbook[] = loadHandbooks(
  import.meta.glob("../../content/emergency/*.md", {
    eager: true,
    import: "default",
    query: "?raw",
  }),
);

const bySlug = new Map(HANDBOOKS.map((handbook) => [handbook.slug, handbook]));

export function findHandbook(slug: string): Handbook | undefined {
  return bySlug.get(slug);
}
