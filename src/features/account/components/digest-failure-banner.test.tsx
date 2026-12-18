// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";

import { RemindersView } from "@/features/reminders/components/reminders-view";
import { reminderDto } from "@/test/api/test-reminder-dto";
import { expectNoSeriousA11yIssues } from "@/test/axe";
import { mockApi } from "@/test/msw/server";
import { renderWithQuery } from "@/test/render-with-query";

import type { DigestAlertResponse } from "../types";
import { DigestFailureBanner } from "./digest-failure-banner";

// A plain link: these tests check what the banner does on click, not the
// navigation, which needs the Next.js router.
vi.mock("next/link", () => ({
  default: ({ href, onClick, ...props }: ComponentProps<"a">) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...props}
    />
  ),
}));

const api = mockApi();

const MESSAGE = "今天的 LINE 摘要沒有送出，請直接在站內查看需處理的項目。";

function alertReturns(body: DigestAlertResponse) {
  api.use(http.get("/api/me/digest-alert", () => HttpResponse.json(body)));
}

function page() {
  return (
    <>
      <DigestFailureBanner />
      <main>
        <h1>提醒</h1>
      </main>
    </>
  );
}

describe("DigestFailureBanner", () => {
  it("tells, in a live region, that today's digest was not sent, with a link to what needs attention", async () => {
    alertReturns({ failedDigestDate: "2026-12-15" });
    renderWithQuery(page());

    const status = screen.getByRole("status");
    expect(await screen.findByText(MESSAGE)).toBeInTheDocument();
    expect(status).toHaveTextContent(MESSAGE);
    expect(
      screen.getByRole("link", { name: "查看需處理項目" }),
    ).toHaveAttribute("href", "/dashboard");
  });

  it("shows nothing when today's digest did not fail", async () => {
    let asked = false;
    api.use(
      http.get("/api/me/digest-alert", () => {
        asked = true;
        return HttpResponse.json({ failedDigestDate: null });
      }),
    );
    renderWithQuery(page());

    await vi.waitFor(() => expect(asked).toBe(true));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("shows nothing when the check fails", async () => {
    api.use(http.get("/api/me/digest-alert", () => HttpResponse.error()));
    const { queryClient } = renderWithQuery(page());

    await vi.waitFor(() =>
      expect(queryClient.getQueryState(["me", "digest-alert"])?.status).toBe(
        "error",
      ),
    );
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("closes, and gives the focus to the page heading", async () => {
    alertReturns({ failedDigestDate: "2026-12-15" });
    renderWithQuery(page());
    await screen.findByText(MESSAGE);

    await userEvent.click(screen.getByRole("button", { name: "關閉提示" }));

    expect(screen.queryByText(MESSAGE)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "提醒" })).toHaveFocus();
  });

  it("opens the dashboard on 需處理", async () => {
    alertReturns({ failedDigestDate: "2026-12-15" });
    api.use(
      http.get("/api/reminders", () =>
        HttpResponse.json({
          items: [
            reminderDto({
              title: "繳房租",
              status: { status: "overdue", daysOverdue: 1 },
            }),
            reminderDto({
              title: "洗車",
              status: { status: "normal", daysLeft: 30 },
            }),
          ],
        }),
      ),
    );
    renderWithQuery(
      <>
        <DigestFailureBanner />
        <RemindersView />
      </>,
    );
    await screen.findByText("洗車");

    await userEvent.click(
      await screen.findByRole("link", { name: "查看需處理項目" }),
    );

    expect(screen.getByLabelText("狀態")).toHaveDisplayValue("需處理");
    expect(screen.queryByText("洗車")).not.toBeInTheDocument();
    expect(screen.getByText("繳房租")).toBeInTheDocument();
  });

  it("passes axe", async () => {
    alertReturns({ failedDigestDate: "2026-12-15" });
    renderWithQuery(page());
    await screen.findByText(MESSAGE);
    await expectNoSeriousA11yIssues();
  });
});
