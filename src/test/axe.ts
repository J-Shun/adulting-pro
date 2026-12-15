// Automatic accessibility check for component tests (UI spec 5: no critical
// or serious axe issues). jsdom has no layout, so colour contrast cannot be
// measured here; that check is left to a real browser.
import axe from "axe-core";
import { expect } from "vitest";

export async function expectNoSeriousA11yIssues(
  container: Element = document.body,
): Promise<void> {
  const { violations } = await axe.run(container, {
    resultTypes: ["violations"],
    rules: { "color-contrast": { enabled: false } },
  });
  const serious = violations
    .filter(({ impact }) => impact === "critical" || impact === "serious")
    .map(({ id, help, nodes }) => `${id}: ${help} (${nodes.length}×)`);
  expect(serious, `axe found:\n${serious.join("\n")}`).toEqual([]);
}
