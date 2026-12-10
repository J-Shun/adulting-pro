// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button } from "@/components/ui/button";

describe("Button", () => {
  it("renders a native button by default", () => {
    render(<Button>儲存</Button>);

    const button = screen.getByRole("button", { name: "儲存" });
    expect(button.tagName).toBe("BUTTON");
  });

  it("renders its child element instead when asChild is set", () => {
    render(
      <Button asChild className="w-full">
        <a href="/emergency">緊急手冊</a>
      </Button>,
    );

    const link = screen.getByRole("link", { name: "緊急手冊" });
    expect(link).toHaveAttribute("href", "/emergency");
    expect(link).toHaveAttribute("data-slot", "button");
    expect(link).toHaveClass("w-full");
  });
});
