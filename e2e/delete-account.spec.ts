// Flow 8: delete the account, signing in with Google again to confirm.
// Exercises US-03-AC1, AC2 and AC4 end to end; each criterion keeps its own
// component or integration test.
import { addFromTemplates, signInAndSkipWelcome, toast } from "./support/app";
import { countRows, findUserId } from "./support/queries";
import { expect, test } from "./support/test";

test("deleting the account removes every row and returns home", async ({
  page,
  account,
  google,
}) => {
  await signInAndSkipWelcome(page);
  await addFromTemplates(page, ["income-tax", "passport"]);
  const userId = (await findUserId(account.email))!;

  // A completion too, so the history has something to delete.
  const title = "確認當年度綜所稅申報資訊";
  await page.getByRole("button", { name: `完成「${title}」` }).click();
  await page
    .getByRole("dialog", { name: `完成「${title}」` })
    .getByRole("button", { name: "確認完成" })
    .click();
  await expect(toast(page, `已完成「${title}」`)).toBeVisible();
  await expect
    .poll(() => countRows(userId))
    .toMatchObject({
      reminders: 2,
      completions: 1,
    });

  await page.getByRole("link", { name: "設定", exact: true }).click();
  await expect(page).toHaveURL("/settings");
  await page.getByRole("button", { name: "刪除帳號" }).click();
  const dialog = page.getByRole("alertdialog", { name: "要刪除帳號嗎？" });
  await dialog.getByRole("button", { name: "確認刪除" }).click();

  // Google is asked for the same account, then the app deletes it and
  // goes home.
  await expect(page).toHaveURL("/");
  expect(google.at(-1)).toEqual({
    callbackURL: "/settings/delete-account",
    loginHint: account.email,
  });

  expect(await findUserId(account.email)).toBeUndefined();
  expect(await countRows(userId)).toEqual({
    reminders: 0,
    completions: 0,
    batches: 0,
    digests: 0,
    sessions: 0,
  });

  // Nothing signed in is left in this browser.
  await page.goto("/dashboard");
  await expect(page).toHaveURL("/auth");
});
