// Contrast of the theme colors in globals.css (UI spec 5, WCAG 1.4.3 and
// 1.4.11). jsdom has no layout, so axe cannot measure contrast in component
// tests; this checks the color pairs the UI uses instead. What the browser
// actually paints (hover, disabled, images) is left to axe in Playwright.
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

type Rgb = readonly [number, number, number];

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");
const root = /:root\s*\{([^}]*)\}/.exec(css)![1]!;

/** Encoded sRGB (0–1) of an `oklch(L C H)` variable in :root. */
function color(name: string): Rgb {
  const match = new RegExp(
    `--${name}:\\s*oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\)`,
  ).exec(root);
  if (!match) throw new Error(`--${name} is not an oklch() color in :root`);
  const [l, c, h] = match.slice(1).map(Number) as [number, number, number];
  // OKLCH → OKLab → linear sRGB (Björn Ottosson's matrices).
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l3 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m3 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s3 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ];
  return linear.map((v) => {
    const x = Math.min(1, Math.max(0, v));
    return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
  }) as unknown as Rgb;
}

/** `top` at `alpha` over `bottom`, mixed the way browsers do: in sRGB. */
function over(top: Rgb, alpha: number, bottom: Rgb): Rgb {
  return top.map((v, i) => v * alpha + bottom[i]! * (1 - alpha)) as never;
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const white: Rgb = [1, 1, 1];
const background = color("background");
const card = color("card");
const muted = color("muted");
const destructive = color("destructive");

describe("theme contrast", () => {
  it("measures known pairs like WebAIM's checker", () => {
    expect(contrast([0, 0, 0], [1, 1, 1])).toBeCloseTo(21);
    // #767676 on white is the classic 4.54:1.
    expect(contrast([0x76 / 255, 0x76 / 255, 0x76 / 255], white)).toBeCloseTo(
      4.54,
      2,
    );
  });

  it.each([
    ["foreground", "background"],
    ["card-foreground", "card"],
    ["popover-foreground", "popover"],
    ["primary-foreground", "primary"],
    ["primary-foreground", "primary-hover"],
    ["secondary-foreground", "secondary"],
    ["accent-foreground", "accent"],
    ["muted-foreground", "background"],
    ["muted-foreground", "card"],
    // Links, the selected navigation item and outline buttons.
    ["primary", "background"],
    ["primary", "card"],
    ["accent-foreground", "accent"],
    ["muted-foreground", "muted"],
    ["destructive", "background"],
    ["destructive", "card"],
    // Status badges (UI spec 1.3). 待設定 uses muted-foreground.
    ["status-overdue", "status-overdue-surface"],
    ["status-due-soon", "status-due-soon-surface"],
    ["status-normal", "status-normal-surface"],
    ["status-completed", "status-completed-surface"],
    ["status-disabled", "status-disabled-surface"],
  ])("%s text on %s is at least 4.5:1", (text, surface) => {
    expect(contrast(color(text), color(surface))).toBeGreaterThanOrEqual(4.5);
  });

  // Notices (bg-destructive/5), the delete button (/10) and its hover (/20),
  // on the page and on a card.
  it.each([
    [0.05, "background", background],
    [0.1, "background", background],
    [0.2, "background", background],
    [0.05, "card", card],
    [0.1, "card", card],
    [0.2, "card", card],
  ])(
    "destructive text on destructive at %s over %s is at least 4.5:1",
    (alpha, _, bottom) => {
      const surface = over(destructive, alpha, bottom);
      expect(contrast(destructive, surface)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each([
    ["background", background],
    ["card", card],
    ["muted", muted],
  ])("the focus ring stands out from %s by at least 3:1", (_, surface) => {
    expect(contrast(color("ring"), surface)).toBeGreaterThanOrEqual(3);
  });
});
