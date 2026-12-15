import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/components/toaster";
import { reminderKeys } from "@/features/reminders/api";
import { leadDaysLabel } from "@/features/reminders/labels";
import { errorMessage, isRetryable } from "@/lib/api/client";

import { accountKeys, settingsQuery, updateSettings } from "./api";
import type { SettingsPatch } from "./schemas";
import type { SettingsResponse } from "./types";

/**
 * Changes a setting with the result on screen at once (UI spec 5). A toast
 * confirms it once saved; when the server refuses, the setting goes back
 * and an error toast says why.
 */
export function useUpdateSettings() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation({
    mutationKey: accountKeys.settingsChanges(),
    mutationFn: updateSettings,
    onMutate: async (patch: SettingsPatch) => {
      // A load in progress would arrive without the change.
      await queryClient.cancelQueries({ queryKey: settingsQuery.queryKey });
      const previous = queryClient.getQueryData(settingsQuery.queryKey);
      if (previous) {
        queryClient.setQueryData(settingsQuery.queryKey, {
          ...previous,
          ...patch,
        });
      }
      return previous;
    },
    onError: (error, patch, previous) => {
      if (previous) {
        queryClient.setQueryData(settingsQuery.queryKey, (current) =>
          current ? revert(current, previous, patch) : previous,
        );
      }
      toast({
        type: "error",
        title: "設定沒有儲存",
        description: errorMessage(error),
        action: isRetryable(error)
          ? { label: "再試一次", onClick: () => mutation.mutate(patch) }
          : undefined,
      });
    },
    onSuccess: (settings, patch) => {
      queryClient.setQueryData(settingsQuery.queryKey, settings);
      toast({ type: "success", title: savedText(patch) });
      // The server computes each reminder's status with the default lead
      // days, so the list must be loaded again: now if the dashboard is on
      // screen, otherwise when it shows again.
      if (patch.leadDaysDefault !== undefined) {
        void queryClient.invalidateQueries({ queryKey: reminderKeys.all });
      }
    },
  });

  return mutation;
}

function savedText(patch: SettingsPatch): string {
  if (patch.leadDaysDefault !== undefined) {
    return `預設提前天數已改為「${leadDaysLabel(patch.leadDaysDefault)}」`;
  }
  return patch.emailPaused ? "已暫停全部 Email" : "已恢復寄送 Email";
}

/** Puts back only what `patch` changed. */
function revert(
  current: SettingsResponse,
  previous: SettingsResponse,
  patch: SettingsPatch,
): SettingsResponse {
  return {
    ...current,
    ...(patch.leadDaysDefault !== undefined && {
      leadDaysDefault: previous.leadDaysDefault,
    }),
    ...(patch.emailPaused !== undefined && {
      emailPaused: previous.emailPaused,
    }),
  };
}
