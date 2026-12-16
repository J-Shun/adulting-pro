// Steps several flows share. They use the app the way a user does, except
// `addFromTemplates`, which calls the API so a flow that is not about the
// Starter Pack can start with reminders already there.
import { randomUUID } from "node:crypto";

import { expect, type Page } from "@playwright/test";

/** Signs in from the sign-in page; the fake Google must be set up. */
export async function signIn(page: Page) {
  await page.goto("/auth");
  await page.getByRole("button", { name: "使用 Google 登入" }).click();
  await expect(page).toHaveURL("/dashboard");
}

/** The first-sign-in dialog. */
export function welcomeDialog(page: Page) {
  return page.getByRole("dialog", { name: "歡迎使用超越初級大人" });
}

/** Signs in and closes the welcome dialog with "先自己看看". */
export async function signInAndSkipWelcome(page: Page) {
  await signIn(page);
  await welcomeDialog(page).getByRole("button", { name: "先自己看看" }).click();
  await expect(welcomeDialog(page)).toBeHidden();
}

/**
 * Creates reminders from templates as one Starter Pack batch, with the
 * signed-in user's cookies, then reloads the dashboard to show them.
 */
export async function addFromTemplates(page: Page, templateIds: string[]) {
  const response = await page.request.post("/api/template-batches", {
    data: { batchId: randomUUID(), templateIds },
  });
  expect(response.status()).toBe(201);
  await page.reload();
}

/**
 * A toast on screen, found by its title. Not getByRole("status"): Radix
 * also copies the text into a hidden live region for screen readers.
 */
export function toast(page: Page, title: string | RegExp) {
  return page.locator("[data-slot=toast]").filter({ hasText: title });
}
