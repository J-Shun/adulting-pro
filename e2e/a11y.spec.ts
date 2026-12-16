// axe in a real browser on every page, drawer, panel, menu and dialog, in
// the open state, on desktop and mobile (DEVELOPMENT_PLAN section 6). The
// component tests already run axe in jsdom; this run adds what needs a
// layout: color-contrast, overlays on the page behind them, hover states,
// and target-size (at least 24px, WCAG 2.2).
//
// Not checkable here: disabled controls (WCAG exempts them, so axe skips
// their contrast) and what a screen reader says.
import {
  addFromTemplates,
  signIn,
  signInAndSkipWelcome,
  toast,
  welcomeDialog,
} from "./support/app";
import { expect, test } from "./support/test";

test("public pages", async ({ page, expectNoA11yIssues }) => {
  for (const path of ["/", "/auth", "/about", "/emergency"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoA11yIssues(path);
  }

  await page.goto("/emergency");
  const cards = page
    .getByRole("main")
    .getByRole("heading", { level: 2 })
    .getByRole("link");
  // A card under the pointer gets a background.
  await cards.first().hover();
  await expectNoA11yIssues("/emergency, card hovered");

  for (const href of await cards.evaluateAll((links) =>
    links.map((link) => link.getAttribute("href")!),
  )) {
    await page.goto(href);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoA11yIssues(href);
  }
});

test("first sign-in: welcome dialog and Starter Pack", async ({
  page,
  expectNoA11yIssues,
}) => {
  await signIn(page);
  const welcome = welcomeDialog(page);
  await expect(welcome).toBeVisible();
  await expectNoA11yIssues("welcome dialog");

  await welcome
    .getByRole("button", { name: "用 Starter Pack 快速開始" })
    .click();
  const pack = page.getByRole("dialog", { name: "台灣生活 Starter Pack" });
  await expect(pack.getByRole("heading", { name: /租屋/ })).toBeVisible();
  await expectNoA11yIssues("Starter Pack question");

  for (let i = 0; i < 4; i += 1) {
    await pack.getByRole("button", { name: "是", exact: true }).click();
  }
  await expect(
    pack.getByRole("heading", { name: "確認要建立的提醒" }),
  ).toBeVisible();
  await expectNoA11yIssues("Starter Pack confirm screen");

  await pack.getByRole("button", { name: "確認建立" }).click();
  await expect(toast(page, /^已建立/)).toBeVisible();
  await expectNoA11yIssues("dashboard after the Starter Pack, with toast");
});

test("dashboard: empty, templates and the new reminder drawer", async ({
  page,
  expectNoA11yIssues,
}) => {
  await signInAndSkipWelcome(page);
  await expect(page.getByText("還沒有任何提醒")).toBeVisible();
  await expectNoA11yIssues("empty dashboard");

  await page.getByRole("button", { name: "手動新增第一筆提醒" }).click();
  const drawer = page.getByRole("dialog", { name: "新增提醒" });
  await expect(drawer).toBeVisible();
  await expectNoA11yIssues("new reminder drawer");
  // Saving without a title shows the errors.
  await drawer.getByRole("button", { name: "儲存" }).click();
  await expect(drawer.getByText(/請輸入/).first()).toBeVisible();
  await expectNoA11yIssues("new reminder drawer with errors");
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();

  await addFromTemplates(page, ["income-tax"]);
  await page.getByRole("button", { name: "使用模板" }).click();
  const templates = page.getByRole("dialog", { name: "使用模板" });
  await expect(templates).toBeVisible();
  await expectNoA11yIssues("templates dialog");

  await templates.getByRole("button", { name: /護照效期/ }).click();
  const prefilled = page.getByRole("dialog", { name: "新增提醒" });
  await expect(prefilled.getByText("已帶入模板內容")).toBeVisible();
  await expectNoA11yIssues("new reminder drawer from a template");
});

test("dashboard: a reminder's panels, menu and dialogs", async ({
  page,
  expectNoA11yIssues,
}) => {
  await signInAndSkipWelcome(page);
  // A ready one (income tax) and one that needs a date (passport).
  await addFromTemplates(page, ["income-tax", "passport"]);
  const title = "確認當年度綜所稅申報資訊";
  await expect(
    page.getByRole("button", { name: title, exact: true }),
  ).toBeVisible();
  await expectNoA11yIssues("dashboard with reminders");

  await page.getByRole("button", { name: `完成「${title}」` }).hover();
  await expectNoA11yIssues("dashboard, complete button hovered");

  await page.getByRole("button", { name: title, exact: true }).click();
  const details = page.getByRole("dialog", { name: title });
  await expect(details).toBeVisible();
  await expectNoA11yIssues("details panel");
  await page.keyboard.press("Escape");
  await expect(details).toBeHidden();

  await page.getByRole("button", { name: `編輯「${title}」` }).click();
  const edit = page.getByRole("dialog", { name: "編輯提醒" });
  await expect(edit).toBeVisible();
  await expectNoA11yIssues("edit drawer");
  await page.keyboard.press("Escape");
  await expect(edit).toBeHidden();

  await page.getByRole("button", { name: "逐項設定" }).click();
  await expect(
    page.getByRole("dialog", { name: /逐項設定 1\/1/ }),
  ).toBeVisible();
  await expectNoA11yIssues("setup walkthrough drawer");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: `完成「${title}」` }).click();
  const complete = page.getByRole("dialog", { name: `完成「${title}」` });
  await expect(complete.getByText(/下一次到期日：/)).toBeVisible();
  await expectNoA11yIssues("complete popover");
  await complete.getByRole("button", { name: "確認完成" }).click();
  await expect(toast(page, `已完成「${title}」`)).toBeVisible();
  await expectNoA11yIssues("dashboard with the completed toast");

  await page.getByRole("button", { name: `更多操作「${title}」` }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expectNoA11yIssues("reminder menu");

  await page.getByRole("menuitem", { name: "刪除" }).click();
  const remove = page.getByRole("alertdialog", {
    name: `要刪除「${title}」嗎？`,
  });
  await expect(remove).toBeVisible();
  await expectNoA11yIssues("delete reminder dialog");
  await remove.getByRole("button", { name: "取消" }).click();
  await expect(remove).toBeHidden();

  await page.getByRole("button", { name: `更多操作「${title}」` }).click();
  await page.getByRole("menuitem", { name: "停用" }).click();
  await expect(toast(page, /已停用/)).toBeVisible();
  await page.getByLabel("狀態").selectOption({ label: "已停用" });
  await page.getByRole("button", { name: `更多操作「${title}」` }).click();
  await page.getByRole("menuitem", { name: "重新啟用" }).click();
  const enable = page.getByRole("dialog", { name: `重新啟用「${title}」` });
  await expect(enable).toBeVisible();
  await expectNoA11yIssues("enable popover");
});

test("settings and account deletion", async ({ page, expectNoA11yIssues }) => {
  await signInAndSkipWelcome(page);
  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "刪除帳號" })).toBeVisible();
  await expectNoA11yIssues("/settings");

  await page.getByRole("button", { name: "刪除帳號" }).click();
  await expect(
    page.getByRole("alertdialog", { name: "要刪除帳號嗎？" }),
  ).toBeVisible();
  await expectNoA11yIssues("delete account dialog");

  // What the page shows when Google sign-in did not complete.
  await page.goto("/settings/delete-account?google=failed");
  await expect(
    page.getByRole("alert").filter({ hasText: "沒有完成 Google 驗證" }),
  ).toBeVisible();
  await expectNoA11yIssues("/settings/delete-account, Google failed");
});
