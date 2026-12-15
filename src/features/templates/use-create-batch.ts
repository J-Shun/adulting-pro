import { useMutation, useQueryClient } from "@tanstack/react-query";

import { reminderKeys, remindersQuery } from "@/features/reminders/api";
import { refreshReminders } from "@/features/reminders/list-cache";

import { createTemplateBatch } from "./api";

/** Creates a batch of reminders and adds them to the cached list. */
export function useCreateBatch() {
  const queryClient = useQueryClient();

  return useMutation({
    // Counts as a change to the reminders, so a refresh waits for it.
    mutationKey: reminderKeys.changes(),
    mutationFn: createTemplateBatch,
    onSuccess: ({ items: created }) => {
      // Show them at once; the refetch below sorts them. A repeated request
      // returns reminders the list may already have.
      queryClient.setQueryData(remindersQuery.queryKey, (items) => {
        if (items === undefined) return undefined;
        const known = new Set(items.map(({ id }) => id));
        return [...items, ...created.filter(({ id }) => !known.has(id))];
      });
    },
    // After a conflict too: the first batch went through, and the list on
    // screen does not have it yet.
    onSettled: () => refreshReminders(queryClient),
  });
}
