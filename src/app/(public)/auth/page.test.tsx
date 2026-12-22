// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { expectNoSeriousA11yIssues } from "@/test/axe";
import AuthPage from "./page";

// Has a test of its own; React cannot render it outside a server.
vi.mock("./unfinished-sign-in", () => ({ UnfinishedSignIn: () => null }));

const noParams = Promise.resolve({});
const props = { params: noParams, searchParams: noParams };

describe("the sign-in page", () => {
  it("US-21-AC3 has one sentence about data and a link to the rest", () => {
    render(<AuthPage {...props} />);

    const link = screen.getByRole("link", { name: "了解更多" });
    expect(link).toHaveAttribute("href", "/about");
    const paragraphs = screen.getAllByRole("paragraph");
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]!.textContent.match(/。/g)).toHaveLength(1);
  });

  it("passes axe", async () => {
    render(<AuthPage {...props} />);
    await expectNoSeriousA11yIssues();
  });
});
