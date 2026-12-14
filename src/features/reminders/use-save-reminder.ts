import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  createReminder,
  reminderKeys,
  remindersQuery,
  updateReminder,
} from "./api";
import { changedFields } from "./form";
import { refreshReminders } from "./list-cache";
import type { ReminderValues } from "./schemas";
import type { ReminderDto } from "./types";

interface SaveReminder {
  /** The reminder being edited, or null to create one. */
  item: ReminderDto | null;
  values: ReminderValues;
}

/** Creates or edits a reminder and keeps the cached list in step. */
export function useSaveReminder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: reminderKeys.changes(),
    mutationFn: ({ item, values }: SaveReminder) =>
      item === null
        ? createReminder(values)
        : updateReminder(item.id, changedFields(item, values)),
    onSuccess: (saved) => {
      // Show the server's answer at once; the refetch below sorts it.
      queryClient.setQueryData(remindersQuery.queryKey, (items) => {
        if (items === undefined) return undefined;
        return items.some(({ id }) => id === saved.id)
          ? items.map((item) => (item.id === saved.id ? saved : item))
          : [...items, saved];
      });
    },
    // After a failure too: "not found" or "conflict" means the list on
    // screen is out of date.
    onSettled: () => refreshReminders(queryClient),
  });
}
