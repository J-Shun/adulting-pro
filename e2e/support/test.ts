// The `test` every spec imports: Playwright's, plus
// - `account`: a Google account no other test uses, so each test starts as
//   a brand-new user and tests never see each other's reminders;
// - `google`: the fake Google sign-in for that account (./fake-google.ts);
// - `expectNoA11yIssues`: axe in the real browser.
import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Page } from "@playwright/test";

import {
  fakeGoogle,
  type GoogleAccount,
  type GoogleRequest,
} from "./fake-google";

type Fixtures = {
  account: GoogleAccount;
  google: GoogleRequest[];
  expectNoA11yIssues: (label: string) => Promise<void>;
};

export const test = base.extend<Fixtures>({
  account: async ({}, use, testInfo) => {
    const id = `${testInfo.project.name}-${testInfo.testId}-${Date.now()}`;
    await use({ email: `e2e-${id}@example.com`, name: "測試使用者" });
  },

  google: async ({ page, account }, use) => {
    await use(await fakeGoogle(page, account));
  },

  expectNoA11yIssues: async ({ page }, use, testInfo) => {
    await use(async (label) => {
      const { violations } = await scan(page);
      const serious = violations.filter(
        ({ impact }) => impact === "critical" || impact === "serious",
      );
      // The full result helps when a check fails in CI.
      if (serious.length > 0) {
        await testInfo.attach(`axe ${label}`, {
          body: JSON.stringify(serious, null, 2),
          contentType: "application/json",
        });
      }
      expect(
        serious.map(
          ({ id, help, nodes }) =>
            `${id}: ${help}\n${nodes.map((n) => `  ${n.target.join(" ")}`).join("\n")}`,
        ),
        `axe on ${label}`,
      ).toEqual([]);
    });
  },
});

export { expect };

/**
 * Every rule axe runs by default, plus target-size (WCAG 2.2 2.5.8, at
 * least 24px), which axe 4.14 leaves off. Unlike the jsdom check
 * (src/test/axe.ts), color-contrast stays on: a real browser lays the page
 * out, so axe sees the actual colours, overlays included.
 */
function scan(page: Page) {
  return new AxeBuilder({ page })
    .options({ rules: { "target-size": { enabled: true } } })
    .analyze();
}
