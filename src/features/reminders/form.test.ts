import { describe, expect, it } from "vitest";

import { TEMPLATES } from "@/features/templates/templates";
import { templateToReminder } from "@/features/templates/to-reminder";
import { reminderDto } from "@/test/api/test-reminder-dto";

import {
  changedFields,
  EMPTY_FORM,
  formValuesOf,
  nextDueFromLastCompleted,
  reminderFormSchemaFor,
  type ReminderFormValues,
} from "./form";

const TODAY = "2026-04-20";
const schema = reminderFormSchemaFor(TODAY);

const airCon: ReminderFormValues = {
  ...EMPTY_FORM,
  title: "洗冷氣濾網",
  kind: "recurring",
  recurrenceMode: "completion_based",
  intervalValue: "3",
  dueSource: "last_completed",
  lastCompletedOn: "2026-04-10",
};

function errorsOf(values: ReminderFormValues): Record<string, string> {
  const result = schema.safeParse(values);
  expect(result.success).toBe(false);
  return Object.fromEntries(
    (result.error?.issues ?? []).map(({ path, message }) => [
      path.join("."),
      message,
    ]),
  );
}

describe("reminderFormSchemaFor", () => {
  it("turns empty inputs into null", () => {
    expect(schema.parse({ ...EMPTY_FORM, title: " 換護照 " })).toEqual({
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

  it("drops the schedule of a form switched back to one-time", () => {
    const values = schema.parse({
      ...airCon,
      kind: "one_time",
      nextDueDate: "2026-06-01",
    });

    expect(values).toMatchObject({
      recurrenceMode: null,
      intervalValue: null,
      intervalUnit: null,
      nextDueDate: "2026-06-01",
    });
  });

  it("treats an empty interval as not set yet, whatever the unit", () => {
    const values = schema.parse({
      ...EMPTY_FORM,
      title: "保養",
      kind: "recurring",
    });

    expect(values).toMatchObject({ intervalValue: null, intervalUnit: null });
  });

  it("accepts full-width digits", () => {
    expect(
      schema.parse({ ...airCon, intervalValue: "１２" }).intervalValue,
    ).toBe(12);
  });

  it("starts a new reminder at 1 week and keeps 當天 (0)", () => {
    const parse = (leadDays: string) =>
      schema.parse({ ...EMPTY_FORM, title: "報稅", leadDays }).leadDays;

    expect(parse(EMPTY_FORM.leadDays)).toBe(7);
    expect(parse("0")).toBe(0);
  });

  it.each(["abc", "1.5"])("rejects the interval %s", (intervalValue) => {
    expect(errorsOf({ ...airCon, intervalValue })).toHaveProperty(
      "intervalValue",
      "週期必須是整數",
    );
  });

  it("reports all problems at once", () => {
    const errors = errorsOf({
      ...airCon,
      title: "",
      intervalValue: "25",
      lastCompletedOn: "2026-04-21",
    });

    expect(Object.keys(errors).sort()).toEqual([
      "intervalValue",
      "lastCompletedOn",
      "title",
    ]);
  });
});

describe("last completed on", () => {
  it("decides the next due date", () => {
    expect(schema.parse(airCon).nextDueDate).toBe("2026-07-10");
  });

  it("accepts today", () => {
    expect(
      schema.parse({ ...airCon, lastCompletedOn: TODAY }).nextDueDate,
    ).toBe("2026-07-20");
  });

  it("needs an interval to count from", () => {
    expect(errorsOf({ ...airCon, intervalValue: "" })).toEqual({
      intervalValue: "請先填週期，才能用上次完成日換算",
    });
  });

  it("keeps the current due date when left empty", () => {
    expect(
      schema.parse({
        ...airCon,
        lastCompletedOn: "",
        nextDueDate: "2026-06-01",
      }).nextDueDate,
    ).toBe("2026-06-01");
  });

  it("is ignored for an item counted from its due date", () => {
    expect(
      schema.parse({
        ...airCon,
        recurrenceMode: "fixed_due_date",
        nextDueDate: "2026-06-01",
      }).nextDueDate,
    ).toBe("2026-06-01");
  });

  it.each([
    { intervalValue: "" },
    { intervalValue: "0" },
    { intervalValue: "99999999" },
    { intervalValue: "1.5" },
    { lastCompletedOn: "" },
  ])("has no result yet with %o", (overrides) => {
    expect(nextDueFromLastCompleted({ ...airCon, ...overrides })).toBeNull();
  });
});

describe("formValuesOf", () => {
  it.each([
    reminderDto({ category: "居家", note: "匯款", leadDays: 0 }),
    reminderDto({ intervalValue: null, intervalUnit: null, nextDueDate: null }),
    reminderDto({
      kind: "one_time",
      recurrenceMode: null,
      intervalValue: null,
      intervalUnit: null,
    }),
  ])("survives a round trip without changes", (item) => {
    const values = schema.parse(formValuesOf(item));

    expect(changedFields(item, values)).toEqual({});
  });

  // The form prefilled from a template must save the same reminder as the
  // Starter Pack makes from it.
  it.each(TEMPLATES)("saves the template $id unchanged", (template) => {
    const prefill = templateToReminder(template, TODAY);

    expect(schema.parse(formValuesOf(prefill))).toEqual(prefill);
  });
});

describe("changedFields", () => {
  it("sends only what the user changed", () => {
    const item = reminderDto({ note: "舊備註", nextDueDate: "2026-03-01" });
    const values = schema.parse({ ...formValuesOf(item), note: "" });

    expect(changedFields(item, values)).toEqual({ note: null });
  });
});
