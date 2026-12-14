// Browser-side access to /api/reminders: query keys, query options and the
// write calls. Components use these instead of fetch or literal keys.
import { queryOptions } from "@tanstack/react-query";

import { apiFetch } from "@/lib/api/client";

import type {
  CompleteReminderInput,
  CreateReminderInput,
  EnableReminderInput,
  UndoCompletionInput,
  UpdateReminderInput,
} from "./schemas";
import type {
  CompleteReminderResponse,
  ListRemindersResponse,
  ReminderDto,
  ReminderLogsResponse,
  ReminderResponse,
} from "./types";

export const reminderKeys = {
  all: ["reminders"] as const,
  list: () => [...reminderKeys.all, "list"] as const,
  logs: (id: string) => [...reminderKeys.all, "logs", id] as const,
  /** The mutation key of everything that changes a reminder. */
  changes: () => [...reminderKeys.all, "change"] as const,
};

/**
 * Every reminder of the user, whatever its lifecycle. Filtering happens in
 * the browser: most filters are on the computed status, which the database
 * does not store, and one person's list is short.
 */
export const remindersQuery = queryOptions({
  queryKey: reminderKeys.list(),
  queryFn: async ({ signal }): Promise<ReminderDto[]> => {
    const { items } = await apiFetch<ListRemindersResponse>("/api/reminders", {
      signal,
    });
    return items;
  },
});

/** The completion history of one reminder, latest first. */
export const reminderLogsQuery = (id: string) =>
  queryOptions({
    queryKey: reminderKeys.logs(id),
    queryFn: ({ signal }) =>
      apiFetch<ReminderLogsResponse>(`/api/reminders/${id}/logs`, { signal }),
  });

export async function createReminder(
  input: CreateReminderInput,
): Promise<ReminderDto> {
  const { item } = await apiFetch<ReminderResponse>("/api/reminders", {
    method: "POST",
    body: input,
  });
  return item;
}

export function completeReminder(
  id: string,
  input: CompleteReminderInput,
): Promise<CompleteReminderResponse> {
  return apiFetch(`/api/reminders/${id}/complete`, {
    method: "POST",
    body: input,
  });
}

export async function undoCompletion(
  id: string,
  input: UndoCompletionInput,
): Promise<ReminderDto> {
  const { item } = await apiFetch<ReminderResponse>(
    `/api/reminders/${id}/undo`,
    { method: "POST", body: input },
  );
  return item;
}

export async function disableReminder(id: string): Promise<ReminderDto> {
  const { item } = await apiFetch<ReminderResponse>(
    `/api/reminders/${id}/disable`,
    { method: "POST" },
  );
  return item;
}

/** Re-enables a disabled reminder, or reopens a completed one-time one. */
export async function enableReminder(
  id: string,
  input: EnableReminderInput,
): Promise<ReminderDto> {
  const { item } = await apiFetch<ReminderResponse>(
    `/api/reminders/${id}/enable`,
    { method: "POST", body: input },
  );
  return item;
}

export function deleteReminder(id: string): Promise<void> {
  return apiFetch(`/api/reminders/${id}`, { method: "DELETE" });
}

export async function updateReminder(
  id: string,
  input: UpdateReminderInput,
): Promise<ReminderDto> {
  const { item } = await apiFetch<ReminderResponse>(`/api/reminders/${id}`, {
    method: "PATCH",
    body: input,
  });
  return item;
}
