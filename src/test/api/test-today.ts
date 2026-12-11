// Fixes "today" for a test file: todayInTaipei() reads new Date(), so faking
// Date pins every computed status. Only Date is faked, so pg's own timers
// and sockets keep working. Postgres's now() (created_at) stays real.
import { afterAll, beforeAll, vi } from "vitest";

/** The day the tests run on, in Taipei. */
export const TODAY = "2026-04-10";

/** Call at the top level of a test file. */
export function freezeToday(): void {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // Noon in Taipei, far from either midnight.
    vi.setSystemTime(new Date("2026-04-10T04:00:00Z"));
  });
  afterAll(() => {
    vi.useRealTimers();
  });
}
