// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { expectNoSeriousA11yIssues } from "@/test/axe";
import AuthPage from "./page";
import { UnfinishedSignIn } from "./unfinished-sign-in";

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

  it("US-01-AC8 says when a sign-in did not finish, without the error code", async () => {
    render(
      await UnfinishedSignIn({
        searchParams: Promise.resolve({ error: "access_denied" }),
      }),
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      /^登入沒有完成，請再試一次。$/,
    );
  });

  it("says nothing about it on a normal visit", async () => {
    expect(await UnfinishedSignIn({ searchParams: noParams })).toBeNull();
  });

  it("passes axe", async () => {
    render(<AuthPage {...props} />);
    await expectNoSeriousA11yIssues();
  });
});
