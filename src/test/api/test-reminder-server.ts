// A stand-in for the reminders API in component tests. It keeps its own list
// and applies completions with the real date engine, so a list loaded again
// later agrees with what the server answered.
import { http, HttpResponse } from "msw";
import type { mockApi } from "@/test/msw/server";

import { completeItem, undoItem } from "@/features/reminders/transitions";
import type { CompleteReminderInput } from "@/features/reminders/schemas";
import type {
  CompleteReminderResponse,
  ReminderDto,
  ReminderLogDto,
  ReminderLogsResponse,
} from "@/features/reminders/types";
import { canComplete, computeStatus } from "@/lib/date";
import type { ApiErrorBody } from "@/lib/api/http";

import { reminderDto } from "./test-reminder-dto";
import { TODAY } from "./test-today";

export const LEAD_DAYS_DEFAULT = 7;

/** Like reminderDto, with the status and canComplete that go with it. */
export function reminderOn(
  today: string,
  overrides: Partial<ReminderDto>,
): ReminderDto {
  const item = reminderDto(overrides);
  return {
    ...item,
    status: computeStatus(item, today, LEAD_DAYS_DEFAULT),
    canComplete: canComplete(item),
  };
}

/** An error in the format of the API. */
export function apiError(status: number, error: ApiErrorBody["error"]) {
  return HttpResponse.json({ error }, { status });
}

export function serveReminders(
  api: ReturnType<typeof mockApi>,
  initial: ReminderDto[],
) {
  const state = {
    items: initial,
    logs: {} as Record<string, ReminderLogDto[]>,
    /** False stands for an item edited since its latest completion. */
    canUndo: true,
    /** Every change asked for: "complete", "undo"… with its body. */
    requests: [] as { action: string; id: string; body: unknown }[],
  };

  const find = (id: unknown) => state.items.find((item) => item.id === id)!;
  const store = (item: ReminderDto) => {
    state.items = state.items.map((old) => (old.id === item.id ? item : old));
    return item;
  };
  const logsOf = (id: string) => (state.logs[id] ??= []);

  api.use(
    http.get("/api/reminders", () => HttpResponse.json({ items: state.items })),
    http.get("/api/reminders/:id/logs", ({ params }) => {
      const logs = logsOf(String(params.id));
      const body: ReminderLogsResponse = {
        logs,
        canUndo: state.canUndo && logs.length > 0,
      };
      return HttpResponse.json(body);
    }),
    http.post("/api/reminders/:id/:action", async ({ params, request }) => {
      const id = String(params.id);
      const action = String(params.action);
      const text = await request.text();
      const body = text === "" ? undefined : JSON.parse(text);
      state.requests.push({ action, id, body });
      const item = find(id);

      if (action === "complete") {
        const { completedOn = TODAY, nextDueDate } =
          body as CompleteReminderInput;
        const done = store(
          completeItem(
            item,
            { completedOn, nextDueDate },
            TODAY,
            LEAD_DAYS_DEFAULT,
          ),
        );
        const log: ReminderLogDto = {
          id: crypto.randomUUID(),
          completedOn,
          dueBefore: item.nextDueDate,
          dueAfter: done.lifecycle === "completed" ? null : done.nextDueDate,
        };
        logsOf(id).unshift(log);
        const answer: CompleteReminderResponse = { item: done, log };
        return HttpResponse.json(answer);
      }

      if (action === "undo") {
        const log = logsOf(id).shift()!;
        return HttpResponse.json({
          item: store(undoItem(item, log, TODAY, LEAD_DAYS_DEFAULT)),
        });
      }

      const change: Partial<ReminderDto> =
        action === "disable"
          ? { lifecycle: "disabled" }
          : { lifecycle: "active", nextDueDate: body.nextDueDate };
      return HttpResponse.json({
        item: store(reminderOn(TODAY, { ...item, ...change })),
      });
    }),
    http.delete("/api/reminders/:id", ({ params }) => {
      const id = String(params.id);
      state.requests.push({ action: "delete", id, body: undefined });
      state.items = state.items.filter((item) => item.id !== id);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return state;
}
