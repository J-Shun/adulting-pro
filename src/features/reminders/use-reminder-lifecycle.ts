import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/components/toaster";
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
 * these wait for the server: the buttons sit in the drawer, where an error
 * can be shown right next to them.
 *
 * `onChange` runs just before the list on screen changes, `onDone` after.
 */
export function useReminderLifecycle({
  onChange,
  onDone,
}: {
  onChange: (id: string) => void;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const shared = {
    mutationKey: reminderKeys.changes(),
    // After a failure too: "not found" or "conflict" means the list on
    // screen is out of date.
    onSettled: () => refreshReminders(queryClient),
  };

  const disable = useMutation({
    ...shared,
    mutationFn: ({ item }: { item: ReminderDto }) => disableReminder(item.id),
    onSuccess: (saved) => {
      onChange(saved.id);
      replaceInList(queryClient, saved.id, saved);
      toast({
        type: "success",
        title: `已停用「${saved.title}」`,
        description: "不會再提醒。之後可以用「已停用」篩選找到它。",
      });
      onDone();
    },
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
      onChange(saved.id);
      replaceInList(queryClient, saved.id, saved);
      const action = item.lifecycle === "completed" ? "重新開啟" : "重新啟用";
      toast({
        type: "success",
        title: `已${action}「${saved.title}」`,
        description: `到期日 ${formatShortDate(nextDueDate, todayInTaipei())}`,
      });
      onDone();
    },
  });

  const remove = useMutation({
    ...shared,
    mutationFn: ({ item }: { item: ReminderDto }) => deleteReminder(item.id),
    onSuccess: (_answer, { item }) => {
      onChange(item.id);
      queryClient.setQueryData(remindersQuery.queryKey, (items) =>
        items?.filter(({ id }) => id !== item.id),
      );
      queryClient.removeQueries({ queryKey: reminderKeys.logs(item.id) });
      toast({ type: "success", title: `已刪除「${item.title}」` });
      onDone();
    },
  });

  return { disable, enable, remove };
}
