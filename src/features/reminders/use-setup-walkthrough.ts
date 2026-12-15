import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";

import { remindersQuery } from "./api";
import type { ReminderDto } from "./types";
import { needingSetup, nextStop, walkthroughIds } from "./walkthrough";

/**
 * "逐項設定" (UI spec 4.1): one item after another, in the order the
 * "待設定" section had when it started. The drawer is the caller's: `show`
 * puts an item in it, `finish` says how many still need setting up after a
 * full round.
 */
export function useSetupWalkthrough({
  show,
  finish,
}: {
  show: (item: ReminderDto) => void;
  finish: (remaining: number) => void;
}) {
  const queryClient = useQueryClient();
  const [walk, setWalk] = useState<{ ids: string[]; index: number } | null>(
    null,
  );
  // Stable, for effect cleanups.
  const stop = useCallback(() => setWalk(null), []);

  // Read at each step rather than from the last render: a save has just
  // put its answer in the cache, and a refetch may have brought changes
  // from another device.
  const latest = () => queryClient.getQueryData(remindersQuery.queryKey) ?? [];

  function visit(ids: string[], from: number) {
    const items = latest();
    const index = nextStop(ids, from, items);
    if (index === null) {
      setWalk(null);
      finish(needingSetup(items));
      return;
    }
    setWalk({ ids, index });
    show(items.find(({ id }) => id === ids[index])!);
  }

  return {
    /** Where the walkthrough is, or null when there is none. */
    step: walk && { position: walk.index + 1, total: walk.ids.length },
    start: () => visit(walkthroughIds(latest()), 0),
    /** After saving or skipping the item on screen. */
    next: () => {
      if (walk) visit(walk.ids, walk.index + 1);
    },
    /** Closed before the end. */
    stop,
  };
}
