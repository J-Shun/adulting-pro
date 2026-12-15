// The test-only handbook samples in src/test/fixtures/emergency, loaded the
// way the official ones are. Page tests mock @/features/emergency/handbooks
// with these, so they do not depend on what the official content says.
import { loadHandbooks } from "@/features/emergency/parse";
import type { Handbook } from "@/features/emergency/schema";

export const TEST_HANDBOOKS: readonly Handbook[] = loadHandbooks(
  import.meta.glob("./fixtures/emergency/test-*.md", {
    eager: true,
    import: "default",
    query: "?raw",
  }),
);

export function findTestHandbook(slug: string): Handbook | undefined {
  return TEST_HANDBOOKS.find((handbook) => handbook.slug === slug);
}
