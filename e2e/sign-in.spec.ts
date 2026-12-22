// Flow 1, first half: a new user signs in with Google and meets the
// welcome dialog once. Exercises US-01-AC1, AC2, AC3 and AC4 end to end;
// each criterion keeps its own component test.
import { cancelAtGoogle } from "./support/fake-google";
import { expect, test } from "./support/test";

test("a new user signs in, skips the welcome dialog and never sees it again", async ({
  page,
  google,
}) => {
  // Signed out, the dashboard sends the visitor to the sign-in page.
  await page.goto("/dashboard");
  await expect(page).toHaveURL("/auth");

  await page.getByRole("button", { name: "使用 Google 登入" }).click();

  await expect(page).toHaveURL("/dashboard");
  expect(google.at(-1)?.callbackURL).toBe("/dashboard");

  const welcome = page.getByRole("dialog", { name: "歡迎使用超越初級大人" });
  await expect(welcome).toBeVisible();
  await welcome.getByRole("button", { name: "先自己看看" }).click();
  await expect(welcome).toBeHidden();

  // The empty dashboard offers both ways to start.
  await expect(
    page.getByRole("button", { name: "用 Starter Pack 快速開始" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "手動新增第一筆提醒" }),
  ).toBeVisible();

  // Signing in again does not bring the dialog back.
  await page.reload();
  await expect(page.getByText("還沒有任何提醒")).toBeVisible();
  await expect(welcome).toBeHidden();
});

// Flow 1 from the home page (US-01-AC6, AC7): a visitor signs in right
// there, and from then on the home page leads straight to the reminders.
test("a visitor signs in from the home page, which then opens the dashboard", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "超越初級大人" }),
  ).toBeVisible();

  await page
    .getByRole("main")
    .getByRole("button", { name: "使用 Google 登入" })
    .click();
  await expect(page).toHaveURL("/dashboard");

  await page.goto("/");
  await expect(page).toHaveURL("/dashboard");
});

// The same as US-01-AC8, through the app's real callback.
test("a visitor who cancels at Google is told so, and can try again", async ({
  page,
  expectNoA11yIssues,
}) => {
  const stopCancelling = await cancelAtGoogle(page);
  await page.goto("/");
  await page.getByRole("button", { name: "使用 Google 登入" }).click();

  await expect(page).toHaveURL(/\/auth\?error=access_denied/);
  await expect(page.getByText("登入沒有完成，請再試一次。")).toBeVisible();
  await expectNoA11yIssues("/auth after a cancelled sign-in");

  await stopCancelling();
  await page.getByRole("button", { name: "使用 Google 登入" }).click();
  await expect(page).toHaveURL("/dashboard");
});
