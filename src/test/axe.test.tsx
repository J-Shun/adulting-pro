// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { expectNoSeriousA11yIssues } from "./axe";

describe("expectNoSeriousA11yIssues", () => {
  it("passes accessible markup", async () => {
    render(<button type="button">儲存</button>);
    await expectNoSeriousA11yIssues();
  });

  it("fails a serious issue, naming the rule", async () => {
    render(<button type="button" />);
    await expect(expectNoSeriousA11yIssues()).rejects.toThrow(/button-name/);
  });
});
