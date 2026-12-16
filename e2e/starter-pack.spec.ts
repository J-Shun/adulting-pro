// Flow 1, second half: from the welcome dialog through the Starter Pack to
// the "待設定" section. Exercises US-01-AC2, US-10-AC1/AC2, US-11-AC1,
// US-12-AC1 and US-22-AC1/AC2 end to end; each criterion keeps its own
// component or integration test.
import { signIn, toast, welcomeDialog } from "./support/app";
import { countRows, findUserId } from "./support/queries";
import { expect, test } from "./support/test";

test("the Starter Pack creates the checked reminders once", async ({
  page,
  account,
}) => {
  await signIn(page);

  const dialog = welcomeDialog(page);
  await dialog
    .getByRole("button", { name: "用 Starter Pack 快速開始" })
    .click();

  // The four questions, in the same dialog: renting yes, car no, scooter
  // skipped, pet no.
  const questions = page.getByRole("dialog", {
    name: "台灣生活 Starter Pack",
  });
  await expect(
    questions.getByRole("heading", { name: /你目前租屋嗎？/ }),
  ).toBeVisible();
  await questions.getByRole("button", { name: "是", exact: true }).click();
  await expect(
    questions.getByRole("heading", { name: /你有汽車嗎？/ }),
  ).toBeVisible();
  await questions.getByRole("button", { name: "否", exact: true }).click();
  await expect(
    questions.getByRole("heading", { name: /你有機車嗎？/ }),
  ).toBeVisible();
  await questions.getByRole("button", { name: "跳過" }).click();
  await expect(
    questions.getByRole("heading", { name: /你有養寵物嗎？/ }),
  ).toBeVisible();
  await questions.getByRole("button", { name: "否", exact: true }).click();

  // The confirm screen lists renting templates, but nothing for the car,
  // scooter or pet, and only has checkboxes.
  await expect(
    questions.getByRole("heading", { name: "確認要建立的提醒" }),
  ).toBeVisible();
  await expect(
    questions.getByRole("checkbox", { name: "房租繳納" }),
  ).toBeChecked();
  await expect(questions.getByRole("checkbox", { name: /汽車/ })).toHaveCount(
    0,
  );
  await expect(questions.getByRole("checkbox", { name: /機車/ })).toHaveCount(
    0,
  );
  await expect(questions.getByRole("checkbox", { name: /寵物/ })).toHaveCount(
    0,
  );
  await expect(questions.getByRole("textbox")).toHaveCount(0);

  const checked = await questions
    .getByRole("checkbox", { checked: true })
    .count();
  expect(checked).toBeGreaterThan(0);

  // A double click still makes one batch.
  await questions.getByRole("button", { name: "確認建立" }).dblclick();
  await expect(questions).toBeHidden();

  await expect(
    toast(page, new RegExp(`已建立 ${checked} 項，其中 \\d+ 項還需要設定`)),
  ).toBeVisible();
  const needsSetup = page.getByRole("region", { name: /待設定/ });
  await expect(needsSetup).toBeVisible();
  await expect(
    needsSetup.getByText("尚未設定・不會寄送提醒").first(),
  ).toBeVisible();

  const userId = await findUserId(account.email);
  expect(userId).toBeDefined();
  expect(await countRows(userId!)).toMatchObject({
    reminders: checked,
    batches: 1,
  });
});
