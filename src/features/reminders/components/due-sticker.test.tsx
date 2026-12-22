// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DueSticker } from "./due-sticker";

const TODAY = "2026-12-22";

describe("DueSticker", () => {
  it("gives screen readers the date as one piece of text", () => {
    const { container } = render(
      <DueSticker
        date="2026-12-19"
        status={{ status: "overdue", daysOverdue: 3 }}
        today={TODAY}
      />,
    );

    expect(screen.getByText("12/19（六）")).toHaveClass("sr-only");
    expect(container.querySelector("time")).toHaveAttribute(
      "datetime",
      "2026-12-19",
    );
  });

  it("adds the year of a date in another year", () => {
    render(
      <DueSticker
        date="2027-02-08"
        status={{ status: "normal", daysLeft: 48 }}
        today={TODAY}
      />,
    );

    expect(screen.getByText("2027/2/8（一）")).toBeInTheDocument();
    expect(screen.getByText("2027")).toHaveAttribute("aria-hidden", "true");
  });

  it("says there is no date yet", () => {
    render(
      <DueSticker
        date={null}
        status={{ status: "needs_setup" }}
        today={TODAY}
      />,
    );

    expect(screen.getByText("沒有日期")).toBeInTheDocument();
    expect(document.querySelector("time")).toBeNull();
  });
});
