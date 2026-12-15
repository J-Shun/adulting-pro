"use client";

import { XIcon } from "lucide-react";
import type { ReactNode, Ref } from "react";

import { Button } from "@/components/ui/button";

export interface BatchResult {
  /** How many the batch created, fixed at that moment. */
  created: number;
  /** The ones that needed setting up then, so `remaining` can be counted. */
  needingSetupIds: string[];
}

/**
 * What a batch from templates created (UI spec 4.1). N and M stay as they
 * were; K, how many of them still need setting up, follows the list.
 */
export function BatchResultBanner({
  result,
  remaining,
  messageRef,
  action,
  onDismiss,
}: {
  result: BatchResult;
  remaining: number;
  /** Takes the focus once the batch is created. */
  messageRef: Ref<HTMLParagraphElement>;
  /** Shown while something is left to set up: "逐項設定". */
  action?: ReactNode;
  onDismiss: () => void;
}) {
  const needed = result.needingSetupIds.length;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-muted p-4">
      <p
        ref={messageRef}
        tabIndex={-1}
        className="flex-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {needed === 0
          ? `已建立 ${result.created} 項，都已設定好。`
          : `已建立 ${result.created} 項，其中 ${needed} 項還需要設定。${
              remaining > 0 ? `目前還剩 ${remaining} 項。` : "都設定好了。"
            }`}
      </p>
      {remaining > 0 && action}
      <Button
        variant="ghost"
        size="icon"
        aria-label="關閉建立結果"
        onClick={onDismiss}
      >
        <XIcon aria-hidden />
      </Button>
    </div>
  );
}
