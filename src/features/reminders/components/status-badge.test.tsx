// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { ItemStatus } from "@/lib/date";

import { StatusBadge } from "./status-badge";

const BADGES: [ItemStatus, string][] = [
  [{ status: "overdue", daysOverdue: 2 }, "逾期 2 天"],
  [{ status: "due_soon", daysLeft: 3 }, "3 天後到期"],
  [{ status: "normal", daysLeft: 30 }, "正常"],
  [{ status: "needs_setup" }, "尚未設定・不會寄送提醒"],
  [{ status: "completed" }, "已完成"],
  [{ status: "disabled" }, "已停用"],
];

describe("StatusBadge", () => {
  it("US-05-AC6 gives every status its own color, icon and text", () => {
    const colors = new Set<string>();
    const icons = new Set<string>();

    for (const [status, text] of BADGES) {
      const { unmount } = render(<StatusBadge status={status} />);
      const badge = screen.getByText(text);
      const icon = badge.querySelector("svg");
      expect(icon).toBeInTheDocument();
      colors.add(badge.className);
      icons.add(icon!.innerHTML);
      unmount();
    }

    expect(colors.size).toBe(BADGES.length);
    expect(icons.size).toBe(BADGES.length);
  });

  it("says 今天到期 instead of counting 0 days", () => {
    render(<StatusBadge status={{ status: "due_soon", daysLeft: 0 }} />);

    expect(screen.getByText("今天到期")).toBeInTheDocument();
  });
});
