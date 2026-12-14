import { describe, expect, it } from "vitest";

import { computeStatus } from "@/lib/date";
import { reminderDto } from "@/test/api/test-reminder-dto";

import { groupByStatus } from "./groups";

const TODAY = "2026-05-01";

// A one-time reminder with the status the server would compute.
function dueOn(
  title: string,
  nextDueDate: string | null,
  leadDays: 7 | 365 = 7,
) {
  const item = reminderDto({ title, kind: "one_time", nextDueDate, leadDays });
  return { ...item, status: computeStatus(item, TODAY, 7) };
}

function titlesByGroup(items: Parameters<typeof groupByStatus>[0]) {
  return groupByStatus(items).map(({ status, items }) => [
    status,
    items.map(({ title }) => title),
  ]);
}

describe("groupByStatus", () => {
  it("US-23-AC2 puts needs-setup first, then overdue, due soon and normal, each by due date", () => {
    expect(
      titlesByGroup([
        dueOn("正常・遠", "2026-12-01"),
        dueOn("即將到期", "2026-05-03"),
        dueOn("正常・近", "2026-06-01"),
        dueOn("逾期 1 天", "2026-04-30"),
        dueOn("待設定", null),
        dueOn("逾期 9 天", "2026-04-22"),
      ]),
    ).toEqual([
      ["needs_setup", ["待設定"]],
      ["overdue", ["逾期 9 天", "逾期 1 天"]],
      ["due_soon", ["即將到期"]],
      ["normal", ["正常・近", "正常・遠"]],
    ]);
  });

  it("US-23-AC3 keeps a passport due in 300 days in due soon, after nearer items", () => {
    const passport = dueOn("換護照", "2027-02-25", 365);
    expect(passport.status).toEqual({ status: "due_soon", daysLeft: 300 });

    expect(titlesByGroup([passport, dueOn("繳保費", "2026-05-04")])).toEqual([
      ["due_soon", ["繳保費", "換護照"]],
    ]);
  });

  it("has no groups without reminders", () => {
    expect(groupByStatus([])).toEqual([]);
  });
});
