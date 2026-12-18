// Flow 13: link LINE, its states and unlinking (US-26, US-27). LINE is the
// fake in ./support/fake-line.ts: the app itself runs as in production.
// Each criterion keeps its own component or integration test; these runs
// check the pieces together in a real browser, with axe on every state.
import { createHmac, randomUUID } from "node:crypto";

import type { Page } from "@playwright/test";

import { addFromTemplates, signInAndSkipWelcome, toast } from "./support/app";
import { E2E_LINE } from "./support/env";
import { fakeLine } from "./support/fake-line";
import { findLineLink, findUserId } from "./support/queries";
import { expect, test } from "./support/test";

const newLineUserId = () => `U${randomUUID().replaceAll("-", "")}`;

function lineSection(page: Page) {
  return page.getByRole("region", { name: "LINE 每日摘要" });
}

/** A follow or unfollow event, signed as LINE signs it. */
async function sendWebhook(
  page: Page,
  type: "follow" | "unfollow",
  lineUserId: string,
) {
  const body = JSON.stringify({
    destination: "Ue2ebot",
    events: [
      {
        type,
        mode: "active",
        timestamp: Date.now(),
        source: { type: "user", userId: lineUserId },
        webhookEventId: randomUUID(),
        deliveryContext: { isRedelivery: false },
      },
    ],
  });
  const signature = createHmac("sha256", E2E_LINE.messagingChannelSecret)
    .update(body)
    .digest("base64");
  const response = await page.request.post("/api/line/webhook", {
    headers: {
      "content-type": "application/json",
      "x-line-signature": signature,
    },
    data: body,
  });
  expect(response.status()).toBe(200);
}

test("linking LINE from the dashboard hint, then unlinking", async ({
  page,
  account,
  expectNoA11yIssues,
}) => {
  // The whole flow with four axe runs: near the default 30 seconds when
  // many browsers run at once.
  test.slow();
  const lineUserId = newLineUserId();
  const visits = await fakeLine(page, { lineUserId, addsFriend: true });
  await signInAndSkipWelcome(page);
  await addFromTemplates(page, ["income-tax"]);
  const userId = (await findUserId(account.email))!;

  // US-26-AC5: a digest reminder, digest on, no LINE.
  await expect(page.getByText("尚未連結 LINE，不會收到每日摘要")).toBeVisible();
  await expectNoA11yIssues("dashboard, LINE hint");
  await page.getByRole("link", { name: "前往設定" }).click();
  await expect(page).toHaveURL("/settings");
  const linkLine = lineSection(page).getByRole("link", { name: "連結 LINE" });
  await expect(linkLine).toBeVisible();
  await expect(page).toHaveTitle(/設定/);
  await expectNoA11yIssues("settings, LINE unlinked");

  await linkLine.click();

  // Back from LINE: linked, told once, and the result is out of the address.
  await expect(toast(page, "已連結 LINE")).toBeVisible();
  await expect(page).toHaveURL("/settings");
  await expect(lineSection(page).getByText(/^已連結 LINE/)).toBeVisible();
  await expectNoA11yIssues("settings, LINE linked");
  expect(visits).toHaveLength(1);
  const asked = visits[0]!.searchParams;
  expect(asked.get("scope")).toBe("openid");
  expect(asked.get("bot_prompt")).toBe("aggressive");
  expect(asked.get("code_challenge_method")).toBe("S256");
  expect(await findLineLink(userId)).toMatchObject({
    lineUserId,
    isFriend: true,
  });

  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "新增提醒" })).toBeVisible();
  await expect(page.getByText("尚未連結 LINE，不會收到每日摘要")).toBeHidden();

  await page.goto("/settings");
  await lineSection(page).getByRole("button", { name: "解除連結" }).click();
  const dialog = page.getByRole("alertdialog", {
    name: "要解除 LINE 連結嗎？",
  });
  await expect(dialog).toBeVisible();
  await expectNoA11yIssues("unlink dialog");
  await dialog.getByRole("button", { name: "解除連結" }).click();

  await expect(toast(page, "已解除 LINE 連結")).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(
    lineSection(page).getByText("尚未連結 LINE，不會收到每日摘要"),
  ).toBeVisible();
  expect(await findLineLink(userId)).toBeUndefined();
});

test("a LINE account that is not a friend, then follows", async ({
  page,
  account,
  expectNoA11yIssues,
}) => {
  const lineUserId = newLineUserId();
  await fakeLine(page, { lineUserId, addsFriend: false });
  await signInAndSkipWelcome(page);
  const userId = (await findUserId(account.email))!;

  await page.goto("/settings");
  await lineSection(page).getByRole("link", { name: "連結 LINE" }).click();

  await expect(toast(page, "已連結 LINE")).toBeVisible();
  const section = lineSection(page);
  await expect(
    section.getByText("尚未加入好友（或已封鎖），收不到每日摘要"),
  ).toBeVisible();
  await expect(
    section.getByRole("link", { name: /加入官方帳號好友/ }),
  ).toHaveAttribute("href", "https://line.me/R/ti/p/%40e2etest");
  await expectNoA11yIssues("settings, LINE not a friend");
  expect(await findLineLink(userId)).toMatchObject({ isFriend: false });

  // Adding the friend later reaches the app through the webhook.
  await sendWebhook(page, "follow", lineUserId);
  await page.reload();
  await expect(section.getByText(/^已連結 LINE/)).toBeVisible();

  // And blocking it does too.
  await sendWebhook(page, "unfollow", lineUserId);
  await page.reload();
  await expect(
    section.getByText("尚未加入好友（或已封鎖），收不到每日摘要"),
  ).toBeVisible();
});

test("cancelling on LINE links nothing and says so", async ({
  page,
  account,
  expectNoA11yIssues,
}) => {
  await fakeLine(page, { cancels: true });
  await signInAndSkipWelcome(page);
  const userId = (await findUserId(account.email))!;

  await page.goto("/settings");
  await lineSection(page).getByRole("link", { name: "連結 LINE" }).click();

  const alert = lineSection(page).getByRole("alert");
  await expect(alert).toContainText("LINE 沒有連結");
  await expect(alert).toContainText("你在 LINE 取消了授權。");
  await expect(alert.getByRole("link", { name: "再試一次" })).toBeVisible();
  await expect(page).toHaveURL("/settings");
  await expectNoA11yIssues("settings, LINE link cancelled");
  expect(await findLineLink(userId)).toBeUndefined();
});
