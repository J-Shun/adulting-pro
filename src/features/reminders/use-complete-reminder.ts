import {
  useIsMutating,
  useMutation,
  useQueryClient,
  type Mutation,
  type QueryClient,
} from "@tanstack/react-query";

import { useToast } from "@/components/toaster";
import { errorMessage, isRetryable } from "@/lib/api/client";
import { todayInTaipei, type CalendarDay } from "@/lib/date";

import {
  completeReminder,
  reminderKeys,
  remindersQuery,
  undoCompletion,
} from "./api";
import { nextDueSummary } from "./labels";
import { refreshReminders, replaceInList } from "./list-cache";
import { completeItem, undoItem } from "./transitions";
import type { ReminderDto, ReminderLogDto } from "./types";

export interface CompleteVariables {
  /** The reminder as the user saw it when they pressed the button. */
  item: ReminderDto;
  /** Left out for "today", which the server then decides: the clock of the
   *  device may be wrong. */
  completedOn?: CalendarDay;
  /** The user's own next due date (see canReplaceNextDue). */
  nextDueDate?: CalendarDay;
}

export interface UndoVariables {
  item: ReminderDto;
  log: ReminderLogDto;
}

function changes(id: string) {
  return {
    mutationKey: reminderKeys.changes(),
    predicate: ({ state }: Mutation) =>
      (state.variables as { item: ReminderDto | null }).item?.id === id,
  };
}

/** Whether a change of this reminder is on its way to the server. */
export function useIsChanging(id: string): boolean {
  return useIsMutating(changes(id)) > 0;
}

/**
 * Shows `change` on the list before the server has answered, and returns the
 * reminder as it was, to put back if the server refuses. Only this one: with
 * a copy of the whole list, one failure would also revert other reminders
 * completed in the meantime.
 */
async function showAtOnce(
  queryClient: QueryClient,
  id: string,
  change: (item: ReminderDto) => ReminderDto,
): Promise<ReminderDto | undefined> {
  // A list that is loading right now would arrive without the change.
  await queryClient.cancelQueries({ queryKey: remindersQuery.queryKey });
  const previous = queryClient
    .getQueryData(remindersQuery.queryKey)
    ?.find((item) => item.id === id);
  if (previous) replaceInList(queryClient, id, change(previous));
  return previous;
}

/**
 * Completing a reminder and undoing that, with the result on screen at once
 * and a toast when the server has confirmed it.
 *
 * `onChange` runs just before the list on screen changes.
 */
export function useCompleteReminder({
  leadDaysDefault,
  onChange,
}: {
  leadDaysDefault: number;
  onChange: (id: string, action: "complete" | "undo") => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();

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

  const undo = useMutation({
    mutationKey: reminderKeys.changes(),
    mutationFn: ({ item, log }: UndoVariables) =>
      undoCompletion(item.id, { logId: log.id }),
    onMutate: ({ item, log }) => {
      onChange(item.id, "undo");
      return showAtOnce(queryClient, item.id, (current) =>
        undoItem(current, log, todayInTaipei(), leadDaysDefault),
      );
    },
    onSuccess: (item) => {
      replaceInList(queryClient, item.id, item);
      toast({ type: "success", title: `已復原「${item.title}」` });
    },
    onError: (error, variables, previous) => {
      const { item } = variables;
      if (previous) replaceInList(queryClient, item.id, previous);
      showError(`無法復原「${item.title}」`, error, () =>
        undo.mutate(variables),
      );
    },
    onSettled: () => refreshReminders(queryClient),
  });

  const complete = useMutation({
    mutationKey: reminderKeys.changes(),
    mutationFn: ({ item, completedOn, nextDueDate }: CompleteVariables) =>
      completeReminder(item.id, {
        completedOn,
        nextDueDate,
        expectedDueDate: item.nextDueDate,
      }),
    onMutate: ({ item, completedOn, nextDueDate }) => {
      const today = todayInTaipei();
      onChange(item.id, "complete");
      return showAtOnce(queryClient, item.id, (current) =>
        // A retry can find the reminder changed; the server will refuse.
        current.canComplete
          ? completeItem(
              current,
              { completedOn: completedOn ?? today, nextDueDate },
              today,
              leadDaysDefault,
            )
          : current,
      );
    },
    onSuccess: ({ item, log }) => {
      replaceInList(queryClient, item.id, item);
      toast({
        type: "success",
        title: `已完成「${item.title}」`,
        description: nextDueSummary(item, todayInTaipei()),
        action: { label: "復原", onClick: () => undo.mutate({ item, log }) },
      });
    },
    onError: (error, variables, previous) => {
      const { item } = variables;
      if (previous) replaceInList(queryClient, item.id, previous);
      showError(`無法完成「${item.title}」`, error, () =>
        complete.mutate(variables),
      );
    },
    onSettled: () => refreshReminders(queryClient),
  });

  return {
    complete: (variables: CompleteVariables) => {
      // The disabled button follows a moment later; a second press before
      // that must not count.
      if (queryClient.isMutating(changes(variables.item.id)) > 0) return;
      complete.mutate(variables);
    },
    undo: undo.mutate,
  };
}
