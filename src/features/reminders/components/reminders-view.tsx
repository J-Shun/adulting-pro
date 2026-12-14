"use client";

import { useQuery } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { todayInTaipei } from "@/lib/date";

import { remindersQuery } from "../api";
import {
  categoriesOf,
  DEFAULT_FILTERS,
  matchesFilters,
  SHOW_ALL,
  STATUS_FILTER_LABELS,
} from "../filters";
import { groupByStatus } from "../groups";
import type { ReminderDto } from "../types";
import { useCompleteReminder } from "../use-complete-reminder";
import { useListFocus } from "../use-list-focus";
import { ReminderDetails } from "./reminder-details";
import { ReminderDrawer } from "./reminder-drawer";
import { ReminderFilterBar } from "./reminder-filter-bar";
import { ReminderListSkeleton } from "./reminder-list-skeleton";
import { ReminderRow } from "./reminder-row";

/** The dashboard below its heading: loading, error, empty and grouped list. */
export function RemindersView({
  leadDaysDefault,
}: {
  leadDaysDefault: number;
}) {
  const { data: items, error, isFetching, refetch } = useQuery(remindersQuery);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [drawer, setDrawer] = useState<{
    open: boolean;
    session: number;
    item: ReminderDto | null;
  }>({ open: false, session: 0, item: null });
  const [details, setDetails] = useState<{
    open: boolean;
    item: ReminderDto | null;
  }>({ open: false, item: null });
  // The reminder just saved, when the current filters leave it out.
  const [hiddenSave, setHiddenSave] = useState<ReminderDto | null>(null);
  const id = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement>(null);
  const newButtonRef = useRef<HTMLButtonElement>(null);

  const focus = useListFocus(containerRef, newButtonRef, items);
  const { complete, undo } = useCompleteReminder({
    leadDaysDefault,
    onChange: (id, action) =>
      action === "complete" ? focus.keepPlace(id) : focus.goTo(id),
  });

  // Next.js hides a page on navigation instead of unmounting it. Close the
  // panels then, so coming back does not show them still open.
  useLayoutEffect(
    () => () => {
      setDrawer((current) => ({ ...current, open: false }));
      setDetails((current) => ({ ...current, open: false }));
    },
    [],
  );

  function openDrawer(item: ReminderDto | null, opener: HTMLElement) {
    openerRef.current = opener;
    focus.forgetPlace();
    setHiddenSave(null);
    setDrawer(({ session }) => ({ open: true, session: session + 1, item }));
  }

  function closeDrawer() {
    setDrawer((current) => ({ ...current, open: false }));
  }

  function openDetails(item: ReminderDto, opener: HTMLElement) {
    openerRef.current = opener;
    focus.forgetPlace();
    setDetails({ open: true, item });
  }

  function closeDetails() {
    setDetails((current) => ({ ...current, open: false }));
  }

  function changeFilters(next: typeof filters) {
    setHiddenSave(null);
    setFilters(next);
  }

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
  const categories = categoriesOf(items);
  const visible = items.filter((item) => matchesFilters(item, filters));
  // With the default filters, an empty list means nothing is in progress,
  // as opposed to a search without a match.
  const unfiltered =
    filters.status === DEFAULT_FILTERS.status &&
    filters.category === DEFAULT_FILTERS.category &&
    filters.keyword.trim() === "";

  return (
    <div ref={containerRef} className="flex flex-col gap-4">
      <Button
        ref={newButtonRef}
        size="lg"
        className="self-start"
        onClick={(event) => openDrawer(null, event.currentTarget)}
      >
        <PlusIcon aria-hidden />
        新增提醒
      </Button>
      {/* A failed refresh keeps the list that is already on screen. */}
      {error !== null && (
        <LoadError
          title="無法更新，目前顯示的可能不是最新資料"
          message={error.message}
          retrying={isFetching}
          onRetry={() => refetch()}
        />
      )}
      {/* Always present, so screen readers announce text added later. */}
      <div role="status" className="empty:hidden">
        {hiddenSave !== null && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted p-4">
            <p className="wrap-anywhere">
              已儲存「{hiddenSave.title}」，不在目前的篩選中。
            </p>
            <Button
              variant="outline"
              onClick={() =>
                changeFilters({
                  ...SHOW_ALL,
                  status: hiddenSave.status.status,
                })
              }
            >
              查看
            </Button>
          </div>
        )}
      </div>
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
            categories={categories}
            onChange={changeFilters}
          />
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {visible.length > 0
              ? `共 ${visible.length} 項`
              : unfiltered
                ? "目前沒有進行中的提醒"
                : "沒有符合的項目"}
          </p>
          {visible.length === 0 && (
            <Button
              variant="outline"
              className="self-start"
              onClick={() =>
                changeFilters(unfiltered ? SHOW_ALL : DEFAULT_FILTERS)
              }
            >
              {unfiltered ? "查看全部" : "清除篩選"}
            </Button>
          )}
          {groupByStatus(visible).map((group) => (
            <section
              key={group.status}
              aria-labelledby={`${id}-${group.status}`}
              className="flex flex-col gap-3 pt-2"
            >
              <h2
                id={`${id}-${group.status}`}
                className="flex items-baseline gap-2 text-lg font-semibold"
              >
                {STATUS_FILTER_LABELS[group.status]}{" "}
                <span className="text-sm font-normal text-muted-foreground">
                  {group.items.length} 項
                </span>
              </h2>
              <ul className="flex flex-col gap-3">
                {group.items.map((item) => (
                  <ReminderRow
                    key={item.id}
                    item={item}
                    today={today}
                    leadDaysDefault={leadDaysDefault}
                    onView={openDetails}
                    onEdit={openDrawer}
                    onComplete={complete}
                  />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
      <ReminderDetails
        open={details.open}
        // As it is now: the list may have been loaded again meanwhile.
        item={items.find(({ id }) => id === details.item?.id) ?? details.item}
        leadDaysDefault={leadDaysDefault}
        onClose={closeDetails}
        onUndo={(variables) => {
          closeDetails();
          undo(variables);
        }}
        onReturnFocus={() => {
          const opener = openerRef.current;
          if (opener?.isConnected) opener.focus();
          // Undoing has moved the row to another group.
          else if (details.item) focus.focusTitle(details.item.id);
        }}
      />
      <ReminderDrawer
        open={drawer.open}
        session={drawer.session}
        item={drawer.item}
        leadDaysDefault={leadDaysDefault}
        categories={categories}
        onClose={closeDrawer}
        onSaved={(saved) => {
          closeDrawer();
          setHiddenSave(matchesFilters(saved, filters) ? null : saved);
        }}
        onComplete={(variables) => {
          closeDrawer();
          complete(variables);
        }}
        onLifecycleChange={focus.keepPlace}
        onReturnFocus={() => {
          const opener = openerRef.current;
          if (!opener?.isConnected && focus.returnToPlace()) return;
          // The change just saved can move the row to another group, which
          // renders a new button, or filter it out altogether.
          const target = opener?.isConnected
            ? opener
            : (containerRef.current?.querySelector<HTMLElement>(
                `[data-reminder-id="${drawer.item?.id}"]`,
              ) ?? newButtonRef.current);
          target?.focus();
        }}
      />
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
