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
  // Better Auth allows 3 sign-in requests per 10 seconds from one IP. Every
  // test runs on this machine, so each one gets its own client address, as
  // real users have; the rate limit itself stays on.
  extraHTTPHeaders: async ({}, use) => {
    const byte = () => Math.floor(Math.random() * 254) + 1;
    await use({ "x-forwarded-for": `10.${byte()}.${byte()}.${byte()}` });
  },

  account: async ({}, use, testInfo) => {
    const id = `${testInfo.project.name}-${testInfo.testId}-${Date.now()}`;
    await use({ email: `e2e-${id}@example.com`, name: "測試使用者" });
  },

  // Automatic: every page answers Google sign-ins as this test's account.
  google: [
    async ({ page, account }, use) => {
      await use(await fakeGoogle(page, account));
    },
    { auto: true },
  ],

  expectNoA11yIssues: async ({ page }, use, testInfo) => {
    await use(async (label) => {
      const { violations } = await scan(page);
      const serious = violations.filter(
        ({ impact }) => impact === "critical" || impact === "serious",
      );
      // The full result, in the HTML report.
      if (serious.length > 0) {
        await testInfo.attach(`axe ${label}`, {
          body: JSON.stringify(serious, null, 2),
          contentType: "application/json",
        });
      }
      // Each element with axe's own reason, which for contrast includes
      // the colours and the ratio it measured.
      expect(
        serious.map(({ id, help, nodes }) =>
          [
            `${id}: ${help}`,
            ...nodes.map(
              ({ target, html, any, all, none }) =>
                `  ${target.join(" ")} ${html.slice(0, 120)}\n    ${[...any, ...all, ...none].map((check) => check.message).join(" / ")}`,
            ),
          ].join("\n"),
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
async function scan(page: Page) {
  // A drawer or dialog fades in; mid-way its text is partly transparent
  // and axe would measure a contrast no one sees for long. Endless
  // animations (spinners, skeletons) never finish, so they are left out.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.effect?.getComputedTiming().endTime !== Infinity,
        )
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
  return new AxeBuilder({ page })
    .options({ rules: { "target-size": { enabled: true } } })
    .analyze();
}
