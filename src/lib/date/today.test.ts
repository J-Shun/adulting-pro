import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";

import { todayInTaipei } from "./today";

const HOUR_MS = 3_600_000;

describe("todayInTaipei", () => {
  // Taipei is UTC+8, so a new Taipei day starts at 16:00 UTC.
  it.each([
    ["2026-12-10T15:59:59.999Z", "2026-12-10"], // 23:59:59.999 in Taipei
    ["2026-12-10T16:00:00.000Z", "2026-12-11"], // 00:00 in Taipei
    ["2026-12-31T15:59:59.999Z", "2026-12-31"], // last moment of the year
    ["2026-12-31T16:00:00.000Z", "2027-01-01"], // new year in Taipei, not yet in UTC
    ["2028-02-28T16:00:00.000Z", "2028-02-29"], // leap day
    ["2026-12-11T00:00:00.000Z", "2026-12-11"], // the digest cron's run time (08:00 Taipei)
  ])("%s → %s", (instant, expected) => {
    expect(todayInTaipei(new Date(instant))).toBe(expected);
  });

  describe("ignores the machine's own timezone", () => {
    const originalTz = process.env.TZ;
    afterEach(() => {
      // Assigning undefined would store the string "undefined", so delete.
      if (originalTz === undefined) delete process.env.TZ;
      else process.env.TZ = originalTz;
    });

    // Each instant falls on a different local day than in Taipei (Dec 11).
    it.each([
      ["America/Los_Angeles", "2026-12-11T02:00:00Z", 10], // 18:00 Dec 10 local
      ["Pacific/Kiritimati", "2026-12-11T12:00:00Z", 12], // 02:00 Dec 12 local (UTC+14)
      ["UTC", "2026-12-10T20:00:00Z", 10], // 20:00 Dec 10 local
    ])("with TZ=%s at %s", (tz, instant, localDate) => {
      process.env.TZ = tz;
      const now = new Date(instant);
      // Guard: prove the TZ change took effect, or this test checks nothing.
      expect(now.getDate()).toBe(localDate);
      expect(todayInTaipei(now)).toBe("2026-12-11");
    });
  });

  it("uses the current time when called without an argument", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-10T16:00:00Z"));
      expect(todayInTaipei()).toBe("2026-12-11");
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects an invalid Date", () => {
    expect(() => todayInTaipei(new Date("not a date"))).toThrow(RangeError);
  });

  // Taiwan has kept UTC+8 without daylight saving since 1980, so "UTC + 8h,
  // then take the UTC date" is an independent oracle for any instant.
  it("equals the UTC date of the instant plus 8 hours", () => {
    fc.assert(
      fc.property(
        fc.date({
          min: new Date("1980-01-01T00:00:00Z"),
          max: new Date("2200-12-31T23:59:59Z"),
          noInvalidDate: true,
        }),
        (instant) => {
          const expected = new Date(instant.getTime() + 8 * HOUR_MS)
            .toISOString()
            .slice(0, 10);
          expect(todayInTaipei(instant)).toBe(expected);
        },
      ),
    );
  });
});
