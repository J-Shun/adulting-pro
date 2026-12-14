"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { todayInTaipei } from "@/lib/date";

import { remindersQuery } from "../api";
import {
  categoriesOf,
  DEFAULT_FILTERS,
  matchesFilters,
  NO_FILTERS,
} from "../filters";
import { ReminderFilterBar } from "./reminder-filter-bar";
import { ReminderListSkeleton } from "./reminder-list-skeleton";
import { ReminderRow } from "./reminder-row";

/** The reminders page below its heading: loading, error, empty and list. */
export function RemindersView() {
  const { data: items, error, isFetching, refetch } = useQuery(remindersQuery);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);

  if (items === undefined) {
    if (error === null) return <ReminderListSkeleton />;
    return (
      <LoadError
        title="提醒載入失敗"
        message={error.message}
        retrying={isFetching}
        onRetry={() => refetch()}
      />
    );
  }

  const today = todayInTaipei();
  const visible = items.filter((item) => matchesFilters(item, filters));

  return (
    <div className="flex flex-col gap-4">
      {/* A failed refresh keeps the list that is already on screen. */}
      {error !== null && (
        <LoadError
          title="無法更新，目前顯示的可能不是最新資料"
          message={error.message}
          retrying={isFetching}
          onRetry={() => refetch()}
        />
      )}
      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-12 text-center">
          <p className="font-medium">還沒有任何提醒</p>
          <p className="text-sm text-muted-foreground">
            把容易忘記的事交給這裡，例如繳房租、洗冷氣或換護照。
          </p>
        </div>
      ) : (
        <>
          <ReminderFilterBar
            filters={filters}
            categories={categoriesOf(items)}
            onChange={setFilters}
          />
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {visible.length === 0
              ? "沒有符合的項目"
              : `共 ${visible.length} 項`}
          </p>
          {visible.length === 0 ? (
            <Button
              variant="outline"
              className="self-start"
              onClick={() => setFilters(NO_FILTERS)}
            >
              清除篩選
            </Button>
          ) : (
            <ul aria-label="提醒清單" className="flex flex-col gap-3">
              {visible.map((item) => (
                <ReminderRow key={item.id} item={item} today={today} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function LoadError({
  title,
  message,
  retrying,
  onRetry,
}: {
  title: string;
  message: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 p-4"
    >
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
      <Button variant="outline" onClick={onRetry} disabled={retrying}>
        {retrying ? "重試中…" : "再試一次"}
      </Button>
    </div>
  );
}
