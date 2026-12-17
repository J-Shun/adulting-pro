import { describe, expect, it } from "vitest";

import {
  completeReminderSchemaFor,
  createReminderSchema,
  enableReminderSchema,
  INTERVAL_MAX,
  INTERVAL_UNITS,
  LEAD_DAYS_OPTIONS,
  listRemindersQuerySchema,
  reminderValuesSchema,
  undoCompletionSchema,
  updateReminderSchema,
  type ReminderValues,
} from "./schemas";

// The messages of a failed parse, keyed by field path ("" for the root).
function issuesOf(result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) {
  expect(result.success).toBe(false);
  const byPath: Record<string, string[]> = {};
  for (const issue of result.error?.issues ?? []) {
    const key = issue.path.join(".");
    (byPath[key] ??= []).push(issue.message);
  }
  return byPath;
}

const recurring: ReminderValues = {
  title: "繳房租",
  category: null,
  note: null,
  kind: "recurring",
  recurrenceMode: "fixed_due_date",
  intervalValue: 1,
  intervalUnit: "month",
  nextDueDate: "2026-03-01",
  leadDays: 7,
  digestEnabled: true,
};

describe("createReminderSchema", () => {
  it("fills in defaults when only the title is given", () => {
    expect(createReminderSchema.parse({ title: "換護照" })).toEqual({
      title: "換護照",
      category: null,
      note: null,
      kind: "one_time",
      recurrenceMode: null,
      intervalValue: null,
      intervalUnit: null,
      nextDueDate: null,
      leadDays: 7,
      digestEnabled: true,
    });
  });

  it("defaults a recurring item to fixed_due_date", () => {
    const parsed = createReminderSchema.parse({
      title: "繳房租",
      kind: "recurring",
    });

    expect(parsed.recurrenceMode).toBe("fixed_due_date");
  });

  it("trims the title and rejects a blank one", () => {
    expect(createReminderSchema.parse({ title: "  洗牙  " }).title).toBe(
      "洗牙",
    );
    expect(issuesOf(createReminderSchema.safeParse({ title: "   " }))).toEqual({
      title: ["請輸入名稱"],
    });
  });

  it("stores empty optional text as null", () => {
    const parsed = createReminderSchema.parse({
      title: "洗牙",
      category: " ",
      note: "",
    });

    expect(parsed.category).toBeNull();
    expect(parsed.note).toBeNull();
  });

  it("rejects keys it does not know, such as a policy number", () => {
    const issues = issuesOf(
      createReminderSchema.safeParse({ title: "保費", policyNumber: "A123" }),
    );

    expect(Object.keys(issues)).toEqual([""]);
  });

  it("rejects days that do not exist and other date formats", () => {
    for (const nextDueDate of ["2026-02-30", "2025-02-29", "2026/03/01"]) {
      expect(
        createReminderSchema.safeParse({ title: "x", nextDueDate }).success,
      ).toBe(false);
    }
    expect(
      createReminderSchema.safeParse({ title: "x", nextDueDate: "2028-02-29" })
        .success,
    ).toBe(true);
  });
});

describe("reminderValuesSchema rules", () => {
  it.each(INTERVAL_UNITS)("accepts 1 and the maximum for unit %s", (unit) => {
    for (const intervalValue of [1, INTERVAL_MAX[unit]]) {
      expect(
        reminderValuesSchema.safeParse({
          ...recurring,
          intervalValue,
          intervalUnit: unit,
        }).success,
      ).toBe(true);
    }
  });

  it.each(INTERVAL_UNITS)(
    "rejects 0 and the maximum + 1 for unit %s",
    (unit) => {
      for (const intervalValue of [0, INTERVAL_MAX[unit] + 1]) {
        const issues = issuesOf(
          reminderValuesSchema.safeParse({
            ...recurring,
            intervalValue,
            intervalUnit: unit,
          }),
        );
        expect(Object.keys(issues)).toEqual(["intervalValue"]);
      }
    },
  );

  it("rejects a fractional interval", () => {
    expect(
      reminderValuesSchema.safeParse({ ...recurring, intervalValue: 1.5 })
        .success,
    ).toBe(false);
  });

  it("allows a recurring item with no interval at all", () => {
    expect(
      reminderValuesSchema.safeParse({
        ...recurring,
        intervalValue: null,
        intervalUnit: null,
      }).success,
    ).toBe(true);
  });

  it("rejects half an interval", () => {
    expect(
      issuesOf(
        reminderValuesSchema.safeParse({ ...recurring, intervalValue: null }),
      ),
    ).toEqual({ intervalValue: ["請輸入週期數值"] });
    expect(
      issuesOf(
        reminderValuesSchema.safeParse({ ...recurring, intervalUnit: null }),
      ),
    ).toEqual({ intervalUnit: ["請選擇週期單位"] });
  });

  it("requires a recurrence mode on a recurring item", () => {
    expect(
      issuesOf(
        reminderValuesSchema.safeParse({ ...recurring, recurrenceMode: null }),
      ),
    ).toEqual({ recurrenceMode: ["請選擇週期基準"] });
  });

  it("rejects schedule fields on a one-time item", () => {
    const issues = issuesOf(
      reminderValuesSchema.safeParse({ ...recurring, kind: "one_time" }),
    );

    expect(Object.keys(issues).sort()).toEqual([
      "intervalUnit",
      "intervalValue",
      "recurrenceMode",
    ]);
  });

  it("accepts only the listed lead days", () => {
    for (const leadDays of LEAD_DAYS_OPTIONS) {
      expect(
        reminderValuesSchema.safeParse({ ...recurring, leadDays }).success,
      ).toBe(true);
    }
    for (const leadDays of [1, 8, -7, 366, null]) {
      expect(
        reminderValuesSchema.safeParse({ ...recurring, leadDays }).success,
      ).toBe(false);
    }
  });
});

describe("updateReminderSchema", () => {
  it("accepts any subset and leaves missing fields out", () => {
    expect(updateReminderSchema.parse({ note: "改到月底" })).toEqual({
      note: "改到月底",
    });
    expect(updateReminderSchema.parse({})).toEqual({});
  });

  it("still validates each field and rejects unknown keys", () => {
    expect(updateReminderSchema.safeParse({ title: "" }).success).toBe(false);
    expect(
      updateReminderSchema.safeParse({ lifecycle: "active" }).success,
    ).toBe(false);
  });

  it("refuses null lead days instead of reading them as a default", () => {
    expect(
      issuesOf(updateReminderSchema.safeParse({ leadDays: null })),
    ).toEqual({ leadDays: ["請從選項中選擇提前天數"] });
  });
});

describe("completeReminderSchemaFor", () => {
  const schema = completeReminderSchemaFor("2026-04-10");

  it("completes today when no date is given", () => {
    expect(schema.parse({})).toEqual({ completedOn: "2026-04-10" });
  });

  it("accepts today and past days", () => {
    expect(schema.parse({ completedOn: "2026-04-10" }).completedOn).toBe(
      "2026-04-10",
    );
    expect(schema.parse({ completedOn: "2025-12-31" }).completedOn).toBe(
      "2025-12-31",
    );
  });

  it("takes an expected due date, null included, and tells it from a missing one", () => {
    expect(
      schema.parse({ expectedDueDate: "2026-03-01" }).expectedDueDate,
    ).toBe("2026-03-01");
    expect(schema.parse({ expectedDueDate: null }).expectedDueDate).toBeNull();
    expect(schema.parse({}).expectedDueDate).toBeUndefined();
    expect(schema.safeParse({ expectedDueDate: "soon" }).success).toBe(false);
  });

  it("rejects tomorrow", () => {
    expect(issuesOf(schema.safeParse({ completedOn: "2026-04-11" }))).toEqual({
      completedOn: ["完成日不能是未來的日期"],
    });
  });
});

describe("action and query schemas", () => {
  it("undo needs a uuid log id", () => {
    expect(undoCompletionSchema.safeParse({}).success).toBe(false);
    expect(undoCompletionSchema.safeParse({ logId: "1" }).success).toBe(false);
    expect(
      undoCompletionSchema.safeParse({
        logId: "3f1c2a4e-8b7d-4c3e-9a1f-2b6d8e0c5a7b",
      }).success,
    ).toBe(true);
  });

  it("enable needs a next due date, or null to say there is none", () => {
    expect(enableReminderSchema.safeParse({}).success).toBe(false);
    // The server takes null only for an item that was disabled without one.
    for (const nextDueDate of ["2026-05-01", null]) {
      expect(enableReminderSchema.safeParse({ nextDueDate }).success).toBe(
        true,
      );
    }
  });

  it("list filters by a known lifecycle only", () => {
    expect(listRemindersQuerySchema.parse({})).toEqual({});
    expect(
      listRemindersQuerySchema.parse({ lifecycle: "disabled" }).lifecycle,
    ).toBe("disabled");
    expect(
      listRemindersQuerySchema.safeParse({ lifecycle: "deleted" }).success,
    ).toBe(false);
  });
});
