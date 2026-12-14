// Changes to the cached reminder list, shared by every hook that writes.
import type { QueryClient } from "@tanstack/react-query";

import { reminderKeys, remindersQuery } from "./api";
import type { ReminderDto } from "./types";

/** Replaces one reminder in the cached list; the others stay as they are. */
export function replaceInList(
  queryClient: QueryClient,
  id: string,
  replacement: ReminderDto,
): void {
  queryClient.setQueryData(remindersQuery.queryKey, (items) =>
    items?.map((item) => (item.id === id ? replacement : item)),
  );
}

/**
 * Loads the list and the histories again once a change is over, whether it
 * worked or not. While another change is still on its way, that one does it
 * instead: the server's list would not have it yet, and the reminder would
 * jump back for a moment.
 */
export function refreshReminders(queryClient: QueryClient): void {
  // Called from onSettled, where the change itself still counts.
  if (queryClient.isMutating({ mutationKey: reminderKeys.changes() }) > 1) {
    return;
  }
  void queryClient.invalidateQueries({ queryKey: reminderKeys.all });
}
