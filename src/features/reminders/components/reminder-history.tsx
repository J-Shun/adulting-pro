import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api/client";
import { formatFullDate } from "@/lib/date-format";

import { reminderLogsQuery } from "../api";
import type { ReminderDto, ReminderLogDto } from "../types";

const SHOWN_AT_FIRST = 5;

/** The completions of a reminder; the latest can be undone (UI spec 4.2). */
export function ReminderHistory({
  item,
  disabled,
  onUndo,
}: {
  item: ReminderDto;
  disabled: boolean;
  onUndo: (log: ReminderLogDto) => void;
}) {
  const { data, error, isFetching, refetch } = useQuery(
    reminderLogsQuery(item.id),
  );
  const [showAll, setShowAll] = useState(false);

  if (data === undefined) {
    if (error === null) {
      return (
        <p role="status" className="text-sm text-muted-foreground">
          載入中…
        </p>
      );
    }
    return (
      <div role="alert" className="flex flex-col items-start gap-2 text-sm">
        <p>完成歷史載入失敗：{errorMessage(error)}</p>
        <Button
          variant="outline"
          disabled={isFetching}
          onClick={() => refetch()}
        >
          再試一次
        </Button>
      </div>
    );
  }

  const { logs, canUndo } = data;
  if (logs.length === 0) {
    return <p className="text-sm text-muted-foreground">還沒有完成紀錄。</p>;
  }

  return (
    <div className="flex flex-col items-start gap-3 text-sm">
      <ul aria-label="完成歷史" className="flex w-full flex-col divide-y">
        {logs.slice(0, showAll ? undefined : SHOWN_AT_FIRST).map((log, i) => (
          <li
            key={log.id}
            className="flex items-center justify-between gap-3 py-2"
          >
            <div>
              <p>{formatFullDate(log.completedOn)} 完成</p>
              <p className="text-muted-foreground">{dueDates(log)}</p>
            </div>
            {i === 0 && canUndo && (
              <Button
                variant="outline"
                aria-label={`復原 ${formatFullDate(log.completedOn)} 的完成`}
                // While fetching, this may no longer be the latest one.
                disabled={disabled || isFetching}
                onClick={() => onUndo(log)}
              >
                復原
              </Button>
            )}
          </li>
        ))}
      </ul>
      {!canUndo && (
        <p className="text-muted-foreground">
          這個項目在完成後已經變更，無法復原。
        </p>
      )}
      {logs.length > SHOWN_AT_FIRST && (
        <Button
          variant="outline"
          aria-expanded={showAll}
          onClick={() => setShowAll(!showAll)}
        >
          {showAll
            ? `只顯示最近 ${SHOWN_AT_FIRST} 筆`
            : `顯示全部 ${logs.length} 筆`}
        </Button>
      )}
    </div>
  );
}

function dueDates({ dueBefore, dueAfter }: ReminderLogDto): string {
  const before =
    dueBefore === null
      ? "原本沒有到期日"
      : `原到期日 ${formatFullDate(dueBefore)}`;
  return dueAfter === null
    ? before
    : `${before}，下一次 ${formatFullDate(dueAfter)}`;
}
