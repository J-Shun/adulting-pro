// Fixes "today" for a test file: todayInTaipei() reads new Date(), so faking
// Date pins every computed status. Only Date is faked, so pg's own timers
// and sockets keep working. Postgres's now() (created_at) stays real.
import { afterAll, beforeAll, vi } from "vitest";

/** The day the tests run on, in Taipei. */
export const TODAY = "2026-04-10";

/** The instant the clock is fixed at: noon in Taipei, far from midnight. */
export const NOW = new Date("2026-04-10T04:00:00Z");

/** Call at the top level of a test file. */
export function freezeToday(): void {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });
  afterAll(() => {
    vi.useRealTimers();
  });
}
