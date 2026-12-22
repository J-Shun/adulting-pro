// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { UnfinishedSignIn } from "./unfinished-sign-in";

describe("UnfinishedSignIn", () => {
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
    expect(
      await UnfinishedSignIn({ searchParams: Promise.resolve({}) }),
    ).toBeNull();
  });
});
