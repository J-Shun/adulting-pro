// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { config } from "@/proxy";
import { expectNoSeriousA11yIssues } from "@/test/axe";
import { TEST_HANDBOOKS } from "@/test/handbooks";

import HandbookPage, {
  generateMetadata,
  generateStaticParams,
} from "./[slug]/page";
import EmergencyLayout, { ensureStatic, metadata } from "./layout";
import EmergencyPage from "./page";

// The pages show the test samples, never the official handbooks, so these
// tests do not depend on (or repeat) what the official content says.
vi.mock("@/features/emergency/handbooks", async () => {
  const { TEST_HANDBOOKS, findTestHandbook } = await import("@/test/handbooks");
  return { HANDBOOKS: TEST_HANDBOOKS, findHandbook: findTestHandbook };
});

const [first, second] = TEST_HANDBOOKS as [
  (typeof TEST_HANDBOOKS)[number],
  (typeof TEST_HANDBOOKS)[number],
];

function inLayout(page: ReactNode) {
  return render(
    <EmergencyLayout params={Promise.resolve({})}>{page}</EmergencyLayout>,
  );
}

/** What Next.js passes to the handbook page for /emergency/{slug}. */
function propsFor(slug: string) {
  return {
    params: Promise.resolve({ slug }),
    searchParams: Promise.resolve({}),
  };
}

async function renderHandbook(slug: string) {
  return inLayout(await HandbookPage(propsFor(slug)));
}

describe("the emergency handbooks", () => {
  it("US-18-AC1 open without signing in: the list and every handbook", async () => {
    // Nothing redirects a visitor, and the pages read no cookie: rendering
    // them here, outside any request, would throw if they did.
    for (const url of [
      "/emergency",
      ...TEST_HANDBOOKS.map(({ slug }) => `/emergency/${slug}`),
    ]) {
      expect(
        unstable_doesMiddlewareMatch({ config, nextConfig: {}, url }),
      ).toBe(false);
    }

    const list = inLayout(<EmergencyPage />);
    const hrefs = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"))
      .filter((href) => href?.startsWith("/emergency/"));
    expect(hrefs).toEqual([
      "/emergency/test-sample-first",
      "/emergency/test-sample-second",
    ]);
    list.unmount();

    for (const href of hrefs) {
      const page = await renderHandbook(href!.split("/").at(-1)!);
      expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
      page.unmount();
    }
  });

  it("US-18-AC2 show 110 and 119 at the top as plain text, never as a call link", async () => {
    for (const page of [
      <EmergencyPage key="list" />,
      await HandbookPage(propsFor(first.slug)),
    ]) {
      const { container, unmount } = inLayout(page);

      const notice = screen.getByRole("region", { name: "安全提示" });
      expect(notice).toHaveTextContent(
        "遇到危險或有人受傷時，先確保自身安全，並撥打 119（消防／救護）或 110（警察）。",
      );
      // Above the page's own content.
      expect(
        notice.compareDocumentPosition(
          screen.getByRole("heading", { level: 1 }),
        ),
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

      expect(container.querySelector('a[href^="tel:"]')).toBeNull();
      for (const control of [
        ...screen.getAllByRole("link"),
        ...screen.queryAllByRole("button"),
      ]) {
        expect(control.textContent).not.toMatch(/110|119/);
      }
      unmount();
    }
    // <meta name="format-detection" content="telephone=no">
    expect(metadata.formatDetection).toEqual({ telephone: false });
  });

  it("US-18-AC3 show the region, source, verification date and version", async () => {
    const list = inLayout(<EmergencyPage />);
    const cards = screen
      .getAllByRole("listitem")
      .filter((item) => within(item).queryByRole("heading", { level: 2 }));
    expect(cards.map((card) => card.textContent)).toEqual([
      "【測試範例】第一篇測試手冊地區測試地區查證日期2026/01/15（四）版本v2",
      "【測試範例】第二篇測試手冊地區另一個測試地區查證日期2025/12/31（三）版本v1",
    ]);
    list.unmount();

    await renderHandbook(first.slug);
    const facts = screen.getAllByRole("definition").map((dd) => dd.textContent);
    expect(facts).toEqual([
      "測試地區",
      "2026/01/15（四）",
      "v2",
      "測試來源甲測試來源乙",
    ]);
    // Every source, each a link named after it.
    expect(screen.getByRole("link", { name: "測試來源甲" })).toHaveAttribute(
      "href",
      "https://example.com/test-source",
    );
    expect(screen.getByRole("link", { name: "測試來源乙" })).toHaveAttribute(
      "href",
      "https://example.com/test-source-two",
    );
  });

  it("says on every handbook, before the first step, that it is for general reference", async () => {
    for (const { slug } of TEST_HANDBOOKS) {
      const { container, unmount } = await renderHandbook(slug);
      const disclaimer = screen.getByText(
        "本手冊依上列官方資料整理，僅供一般參考；法規以主管機關最新公告為準。",
      );
      expect(
        disclaimer.compareDocumentPosition(container.querySelector("ol")!),
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      unmount();
    }
  });

  it("US-18-AC4 read well with a screen reader: numbered steps, key points in words", async () => {
    const { container } = await renderHandbook(first.slug);

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const steps = within(container.querySelector("ol")!).getAllByRole("region");
    expect(
      steps.map(
        (step) => within(step).getByRole("heading", { level: 2 }).textContent,
      ),
    ).toEqual(["步驟 1：測試步驟甲", "步驟 2：測試步驟乙"]);
    expect(
      within(steps[0]!)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["這是測試動作一。", "重點：這是測試重點動作。"]);
    // The icon is decoration; the words say it is a key point.
    expect(within(steps[0]!).getByText("這是測試重點動作。").tagName).toBe(
      "STRONG",
    );

    await expectNoSeriousA11yIssues();
  });

  it("passes axe on the list too", async () => {
    inLayout(<EmergencyPage />);
    await expectNoSeriousA11yIssues();
  });

  it("builds a page for every handbook, and only those", async () => {
    expect(ensureStatic).toBe("navigation");
    expect(generateStaticParams()).toEqual([
      { slug: first.slug },
      { slug: second.slug },
    ]);
    await expect(
      HandbookPage(propsFor("no-such-handbook")),
    ).rejects.toMatchObject({
      digest: expect.stringContaining("404"),
    });
  });

  it("titles each handbook page with the handbook", async () => {
    expect(await generateMetadata(propsFor(first.slug))).toEqual({
      title: first.title,
    });
  });

  it("offers the way to the reminders without reading the session", () => {
    inLayout(<EmergencyPage />);
    expect(screen.getByRole("link", { name: "我的提醒" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
  });
});
