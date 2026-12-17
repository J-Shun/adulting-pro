import { useMutation, useQueryClient } from "@tanstack/react-query";

import { useToast } from "@/components/toaster";
import { errorMessage, isRetryable } from "@/lib/api/client";

import { accountKeys, settingsQuery, updateSettings } from "./api";
import type { SettingsPatch } from "./schemas";

/**
 * Pauses or resumes all email with the result on screen at once (UI spec
 * 5). A toast confirms it once saved; when the server refuses, the switch
 * goes back and an error toast says why.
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
      if (previous) queryClient.setQueryData(settingsQuery.queryKey, previous);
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
      toast({
        type: "success",
        title: patch.digestPaused ? "已暫停全部 Email" : "已恢復寄送 Email",
      });
    },
  });

  return mutation;
}
