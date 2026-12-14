import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/components/toaster";
import { errorMessage, isRetryable } from "@/lib/api/client";
import { todayInTaipei, type CalendarDay } from "@/lib/date";
import { formatShortDate } from "@/lib/date-format";

import {
  deleteReminder,
  disableReminder,
  enableReminder,
  reminderKeys,
  remindersQuery,
} from "./api";
import { refreshReminders, replaceInList } from "./list-cache";
import type { ReminderDto } from "./types";

/**
 * Disabling, re-enabling (or reopening) and deleting. Unlike completing,
 * these wait for the server. `enable` and `remove` leave their error to the
 * panel they were started from; `disable` has none, and shows a toast.
 *
 * `onChange` runs just before the list on screen changes. The component may
 * be gone after that: the row moves to another group.
 */
export function useReminderLifecycle({
  onChange,
}: {
  onChange: (id: string, action: "change" | "undo") => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const shared = {
    mutationKey: reminderKeys.changes(),
    // After a failure too: "not found" or "conflict" means the list on
    // screen is out of date.
    onSettled: () => refreshReminders(queryClient),
  };

  function showError(title: string, error: unknown, retry: () => void) {
    toast({
      type: "error",
      title,
      description: errorMessage(error),
      action: isRetryable(error)
        ? { label: "再試一次", onClick: retry }
        : undefined,
    });
  }

  // Enabling with the date it has, or still none, changes nothing else.
  const undoDisable = useMutation({
    ...shared,
    mutationFn: ({ item }: { item: ReminderDto }) =>
      enableReminder(item.id, { nextDueDate: item.nextDueDate }),
    onSuccess: (saved) => {
      onChange(saved.id, "undo");
      replaceInList(queryClient, saved.id, saved);
      toast({ type: "success", title: `已復原「${saved.title}」` });
    },
    onError: (error, variables) =>
      showError(`無法復原「${variables.item.title}」`, error, () =>
        undoDisable.mutate(variables),
      ),
  });

  const disable = useMutation({
    ...shared,
    mutationFn: ({ item }: { item: ReminderDto }) => disableReminder(item.id),
    onSuccess: (saved) => {
      onChange(saved.id, "change");
      replaceInList(queryClient, saved.id, saved);
      toast({
        type: "success",
        title: `已停用「${saved.title}」`,
        description: "不會再提醒。之後可以用「已停用」篩選找到它。",
        action: {
          label: "復原",
          onClick: () => undoDisable.mutate({ item: saved }),
        },
      });
    },
    onError: (error, variables) =>
      showError(`無法停用「${variables.item.title}」`, error, () =>
        disable.mutate(variables),
      ),
  });

  const enable = useMutation({
    ...shared,
    mutationFn: ({
      item,
      nextDueDate,
    }: {
      item: ReminderDto;
      nextDueDate: CalendarDay;
    }) => enableReminder(item.id, { nextDueDate }),
    onSuccess: (saved, { item, nextDueDate }) => {
      onChange(saved.id, "change");
      replaceInList(queryClient, saved.id, saved);
      const action = item.lifecycle === "completed" ? "重新開啟" : "重新啟用";
      toast({
        type: "success",
        title: `已${action}「${saved.title}」`,
        description: `到期日 ${formatShortDate(nextDueDate, todayInTaipei())}`,
      });
    },
  });

  const remove = useMutation({
    ...shared,
    mutationFn: ({ item }: { item: ReminderDto }) => deleteReminder(item.id),
    onSuccess: (_answer, { item }) => {
      onChange(item.id, "change");
      queryClient.setQueryData(remindersQuery.queryKey, (items) =>
        items?.filter(({ id }) => id !== item.id),
      );
      queryClient.removeQueries({ queryKey: reminderKeys.logs(item.id) });
      toast({ type: "success", title: `已刪除「${item.title}」` });
    },
  });

  return { disable, enable, remove };
}
