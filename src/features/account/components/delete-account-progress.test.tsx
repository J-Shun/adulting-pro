// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { expectNoSeriousA11yIssues } from "@/test/axe";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import { DeleteAccountProgress } from "./delete-account-progress";

const { hardNavigate } = vi.hoisted(() => ({ hardNavigate: vi.fn() }));
vi.mock("@/lib/hard-navigate", () => ({ hardNavigate }));
vi.mock("next/link", () => ({
  default: (props: ComponentProps<"a">) => <a {...props} />,
}));

const api = mockApi();

let deletes: number;

function answerDelete(response: () => Response) {
  api.use(
    http.delete("/api/me", () => {
      deletes += 1;
      return response();
    }),
  );
}

const apiError = (status: number, code: string, message: string) =>
  HttpResponse.json({ error: { code, message } }, { status });

beforeEach(() => {
  vi.resetAllMocks();
  deletes = 0;
});

function renderWithPersonalData(googleFailed = false) {
  const view = renderWithQuery(
    <DeleteAccountProgress googleFailed={googleFailed} />,
  );
  view.queryClient.setQueryData(["reminders", "list"], [{ title: "繳房租" }]);
  return view;
}

describe("DeleteAccountProgress", () => {
  it("US-03-AC4 deletes the account, clears this tab's data and goes to the home page", async () => {
    answerDelete(() => new HttpResponse(null, { status: 204 }));
    const { queryClient } = renderWithPersonalData();

    expect(screen.getByRole("status")).toHaveTextContent("正在刪除帳號");
    await vi.waitFor(() =>
      expect(hardNavigate).toHaveBeenCalledExactlyOnceWith("/"),
    );
    expect(queryClient.getQueryCache().getAll()).toEqual([]);
    expect(deletes).toBe(1);
  });

  it("explains a sign-in that came too late or with another account", async () => {
    answerDelete(() =>
      apiError(403, "forbidden", "沒有在 5 分鐘內完成重新驗證，帳號沒有刪除"),
    );
    renderWithPersonalData();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("沒有在 5 分鐘內完成重新驗證");
    expect(alert).toHaveTextContent("改用原本的帳號");
    expect(screen.getByRole("link", { name: "回設定頁" })).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(
      screen.queryByRole("button", { name: "再試一次" }),
    ).not.toBeInTheDocument();
    expect(hardNavigate).not.toHaveBeenCalled();
  });

  it("can try again after a server error", async () => {
    answerDelete(() => apiError(500, "internal_error", "伺服器發生錯誤"));
    renderWithPersonalData();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "帳號沒有刪除：伺服器發生錯誤",
    );

    answerDelete(() => new HttpResponse(null, { status: 204 }));
    await userEvent.click(screen.getByRole("button", { name: "再試一次" }));

    await vi.waitFor(() => expect(hardNavigate).toHaveBeenCalledWith("/"));
    expect(deletes).toBe(2);
  });

  it("deletes nothing when the Google sign-in did not complete", async () => {
    answerDelete(() => new HttpResponse(null, { status: 204 }));
    renderWithPersonalData(true);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "沒有完成 Google 驗證，帳號沒有刪除",
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(deletes).toBe(0);
  });

  it("passes axe, deleting and failed", async () => {
    answerDelete(() => apiError(500, "internal_error", "伺服器發生錯誤"));
    renderWithPersonalData();
    await expectNoSeriousA11yIssues();
    await screen.findByRole("alert");
    await expectNoSeriousA11yIssues();
  });
});
