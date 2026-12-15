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
        <a href="https://example.com">外部連結</a>
      </Button>,
    );

    const link = screen.getByRole("link", { name: "外部連結" });
    expect(link).toHaveAttribute("href", "https://example.com");
    expect(link).toHaveAttribute("data-slot", "button");
    expect(link).toHaveClass("w-full");
  });
});
