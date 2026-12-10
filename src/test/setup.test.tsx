// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

// Checks that the test toolchain itself works: jsdom, React rendering,
// jest-dom matchers and user-event.
//
// Feature tests name their acceptance criterion from docs/USER_STORIES.md:
//   it("US-05-AC2 shows the next due date before completing", ...)
// This file tests no acceptance criterion, so its tests carry no ID.

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button type="button" onClick={() => setCount((c) => c + 1)}>
      已完成 {count} 次
    </button>
  );
}

describe("test setup", () => {
  it("renders a component and handles a click", async () => {
    const user = userEvent.setup();
    render(<Counter />);

    const button = screen.getByRole("button", { name: "已完成 0 次" });
    await user.click(button);

    expect(button).toHaveTextContent("已完成 1 次");
  });
});
