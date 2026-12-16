// Flow 3: complete a reminder, then undo from the toast. Exercises
// US-07-AC1/AC7 and US-08-AC1 end to end; each criterion keeps its own
// component or integration test.
import { todayInTaipei } from "../src/lib/date";

import { addFromTemplates, signInAndSkipWelcome, toast } from "./support/app";
import { countRows, findUserId } from "./support/queries";
import { expect, test } from "./support/test";

// The income tax template is fully set up (every year on 5/1), so it can be
// completed straight away.
const TITLE = "確認當年度綜所稅申報資訊";

test("completing a reminder and undoing it puts the due date back", async ({
  page,
  account,
}) => {
  await signInAndSkipWelcome(page);
  await addFromTemplates(page, ["income-tax"]);
  const userId = (await findUserId(account.email))!;

  const row = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: TITLE }) });
  await expect(row).toBeVisible();
  const before = await row.innerText();

  await row.getByRole("button", { name: `完成「${TITLE}」` }).click();
  const panel = page.getByRole("dialog", { name: `完成「${TITLE}」` });
  // The completion date is today unless changed.
  await expect(panel.getByLabel("完成日期")).toHaveValue(todayInTaipei());
  await expect(panel.getByText(/下一次到期日：/)).toBeVisible();
  await panel.getByRole("button", { name: "確認完成" }).click();

  const completed = toast(page, `已完成「${TITLE}」`);
  await expect(completed).toBeVisible();
  // The pointer on the toast pauses its 5 seconds, as it does for a user.
  await completed.hover();
  await expect.poll(() => countRows(userId)).toMatchObject({ completions: 1 });
  // The next due date moved a year on.
  await expect.poll(() => row.innerText()).not.toBe(before);

  await completed.getByRole("button", { name: "復原" }).click();

  await expect(toast(page, `已復原「${TITLE}」`)).toBeVisible();
  await expect.poll(() => row.innerText()).toBe(before);
  await expect.poll(() => countRows(userId)).toMatchObject({ completions: 0 });
});
