// Flow 6: a visitor who never signed in reads every emergency handbook.
// Exercises US-18-AC1 to AC4 end to end; each criterion keeps its own
// component test.
import { expect, test } from "./support/test";

test("a signed-out visitor reads every handbook", async ({ page }) => {
  await page.goto("/emergency");
  await expect(page).toHaveURL("/emergency");
  await expect(
    page.getByRole("heading", { level: 1, name: /緊急/ }),
  ).toBeVisible();

  const links = page
    .getByRole("main")
    .getByRole("heading", { level: 2 })
    .getByRole("link");
  const titles = await links.allInnerTexts();
  expect(titles.length).toBeGreaterThan(0);

  for (const title of titles) {
    await page.goto("/emergency");
    await page.getByRole("link", { name: title, exact: true }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: title }),
    ).toBeVisible();

    // 110 and 119 are plain text: nothing on the page dials a number.
    const notice = page.getByRole("region", { name: "安全提示" });
    await expect(notice).toContainText("119");
    await expect(notice).toContainText("110");
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);

    // Where it applies, how current it is, and where it comes from.
    for (const term of ["地區", "查證日期", "版本", "來源"]) {
      await expect(
        page.getByRole("term").filter({ hasText: term }),
      ).toBeVisible();
    }

    // The steps are a numbered list.
    await expect(page.locator("main ol > li").first()).toBeVisible();
  }
});
