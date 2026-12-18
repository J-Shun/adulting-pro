"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutTemplateIcon, PlusIcon } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { useToast } from "@/components/toaster";
import { Button } from "@/components/ui/button";
import { markWelcomeSeen, settingsQuery } from "@/features/account/api";
import {
  LineLinkHint,
  lineDigestNote,
} from "@/features/line/components/line-link-hint";
import {
  TemplatesDialog,
  type TemplatesEntry,
} from "@/features/templates/components/templates-dialog";
import type { Template } from "@/features/templates/schema";
import { templateToReminder } from "@/features/templates/to-reminder";
import { todayInTaipei } from "@/lib/date";

import { remindersQuery } from "../api";
import {
  categoriesOf,
  DEFAULT_FILTERS,
  matchesFilters,
  SHOW_ALL,
  STATUS_FILTER_LABELS,
} from "../filters";
import { useFilterRequest } from "../filter-request";
import { groupByStatus } from "../groups";
import type { ReminderValues } from "../schemas";
import type { ReminderDto } from "../types";
import { useCompleteReminder } from "../use-complete-reminder";
import { useListFocus } from "../use-list-focus";
import { useSetupWalkthrough } from "../use-setup-walkthrough";
import { ReminderDetails } from "./reminder-details";
import { ReminderDrawer } from "./reminder-drawer";
import { ReminderFilterBar } from "./reminder-filter-bar";
import { ReminderListSkeleton } from "./reminder-list-skeleton";
import { ReminderRow } from "./reminder-row";

/** The dashboard below its heading: loading, error, empty and grouped list. */
export function RemindersView({
  showWelcome = false,
}: {
  /** A first sign-in: open the welcome dialog (US-01-AC2). */
  showWelcome?: boolean;
}) {
  const { data: items, error, isFetching, refetch } = useQuery(remindersQuery);
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [drawer, setDrawer] = useState<{
    open: boolean;
    session: number;
    item: ReminderDto | null;
    // A template's values for a new reminder.
    prefill: ReminderValues | null;
  }>({ open: false, session: 0, item: null, prefill: null });
  const [templates, setTemplates] = useState<{
    open: boolean;
    session: number;
    entry: TemplatesEntry;
  }>({ open: false, session: 0, entry: "choose" });
  const [details, setDetails] = useState<{
    open: boolean;
    item: ReminderDto | null;
  }>({ open: false, item: null });
  // The reminder just saved, when the current filters leave it out.
  const [hiddenSave, setHiddenSave] = useState<ReminderDto | null>(null);
  const statusFilterRef = useRef<HTMLSelectElement>(null);

  // A filter asked for elsewhere, such as by the digest failure notice:
  // set it while rendering, then clear the request and move the focus to
  // the status filter, which screen readers then read out.
  const filterRequest = useFilterRequest();
  const [handledRequest, setHandledRequest] = useState<number | null>(null);
  const request = filterRequest.request;
  if (request !== null && request.id !== handledRequest) {
    setHandledRequest(request.id);
    setHiddenSave(null);
    setFilters({ ...DEFAULT_FILTERS, status: request.status });
  }
  const clearRequest = filterRequest.clear;
  useEffect(() => {
    if (request === null) return;
    clearRequest(request.id);
    statusFilterRef.current?.focus();
  }, [request, clearRequest]);
  const id = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement>(null);
  const newButtonRef = useRef<HTMLButtonElement>(null);
  // The 待設定 section's "逐項設定", where a batch leaves the focus.
  const setupButtonRef = useRef<HTMLButtonElement>(null);
  // Where the focus goes once the templates dialog is gone.
  const afterTemplatesRef = useRef<"opener" | "setup" | "drawer">("opener");
  // Where the focus goes once the drawer is gone.
  const afterDrawerRef = useRef<"opener" | "walkthrough">("opener");
  const toast = useToast();

  const { stop: stopWalkthrough, ...walkthrough } = useSetupWalkthrough({
    show: (item) =>
      setDrawer(({ session }) => ({
        open: true,
        session: session + 1,
        item,
        prefill: null,
      })),
    finish: (remaining) => {
      toast({
        type: "success",
        title:
          remaining === 0
            ? "待設定的項目都補完了"
            : `還有 ${remaining} 項待設定`,
      });
      // With the drawer open, onReturnFocus does this once it is gone.
      if (drawer.open) closeDrawer();
      else returnFocusFromWalkthrough();
    },
  });

  function startWalkthrough(opener: HTMLElement | null) {
    openerRef.current = opener;
    afterDrawerRef.current = "walkthrough";
    setHiddenSave(null);
    walkthrough.start();
  }

  // Back to the "逐項設定" pressed, unless it is gone with the section.
  function returnFocusFromWalkthrough() {
    const opener = openerRef.current;
    (opener?.isConnected ? opener : newButtonRef.current)?.focus();
  }

  const focus = useListFocus(containerRef, newButtonRef, items);
  const { complete, undo } = useCompleteReminder({
    onChange: (id, action) =>
      action === "complete" ? focus.keepPlace(id) : focus.goTo(id),
  });

  // Next.js hides a page on navigation instead of unmounting it. Close the
  // panels then, so coming back does not show them still open.
  useLayoutEffect(
    () => () => {
      setDrawer((current) => ({ ...current, open: false }));
      setDetails((current) => ({ ...current, open: false }));
      setTemplates((current) => ({ ...current, open: false }));
      stopWalkthrough();
    },
    [stopWalkthrough],
  );

  function openDrawer(
    item: ReminderDto | null,
    opener: HTMLElement | null,
    prefill: ReminderValues | null = null,
  ) {
    if (opener) openerRef.current = opener;
    afterDrawerRef.current = "opener";
    setHiddenSave(null);
    setDrawer(({ session }) => ({
      open: true,
      session: session + 1,
      item,
      prefill,
    }));
  }

  function openTemplates(entry: TemplatesEntry, opener: HTMLElement | null) {
    openerRef.current = opener;
    afterTemplatesRef.current = "opener";
    setHiddenSave(null);
    setTemplates(({ session }) => ({
      open: true,
      session: session + 1,
      entry,
    }));
  }

  // The welcome dialog, once. It counts as seen as soon as it opens, so it
  // never shows again whichever way it is closed (US-01-AC3). Not again
  // either when Next.js shows this hidden page again: the ref remembers.
  const welcomedRef = useRef(false);
  useEffect(() => {
    if (!showWelcome || welcomedRef.current) return;
    welcomedRef.current = true;
    openTemplates("welcome", null);
    // If this fails, the welcome shows once more at the next sign-in.
    markWelcomeSeen().catch(() => {});
  }, [showWelcome]);

  function closeTemplates() {
    setTemplates((current) => ({ ...current, open: false }));
  }

  /** A single template: the new reminder form, prefilled (US-24-AC3). */
  function pickTemplate(template: Template) {
    afterTemplatesRef.current = "drawer";
    closeTemplates();
    // The opener stays "使用模板", for when the form closes.
    openDrawer(null, null, templateToReminder(template, todayInTaipei()));
  }

  /** What a batch created, as a toast (UI spec 4.1). */
  function showBatchResult(created: ReminderDto[]) {
    const needed = created.filter(
      ({ status }) => status.status === "needs_setup",
    ).length;
    // Ready to start setting up from the keyboard; the toast is read out.
    afterTemplatesRef.current = needed > 0 ? "setup" : "opener";
    closeTemplates();
    // Already loaded by the LINE hint on this page.
    const description = lineDigestNote(
      queryClient.getQueryData(settingsQuery.queryKey),
    );
    toast(
      needed > 0
        ? {
            type: "success",
            title: `已建立 ${created.length} 項，其中 ${needed} 項還需要設定`,
            description,
            action: {
              label: "逐項設定",
              onClick: () => startWalkthrough(setupButtonRef.current),
            },
          }
        : {
            type: "success",
            title: `已建立 ${created.length} 項，都已設定好`,
            description,
          },
    );
  }

  function returnFocusFromTemplates() {
    switch (afterTemplatesRef.current) {
      case "drawer":
        // The drawer has taken the focus.
        return;
      case "setup":
        (setupButtonRef.current ?? newButtonRef.current)?.focus();
        return;
      case "opener": {
        const opener = openerRef.current;
        (opener?.isConnected ? opener : newButtonRef.current)?.focus();
      }
    }
  }

  function closeDrawer() {
    setDrawer((current) => ({ ...current, open: false }));
  }

  function openDetails(item: ReminderDto, opener: HTMLElement) {
    openerRef.current = opener;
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
      <div className="flex flex-wrap gap-2">
        <Button
          ref={newButtonRef}
          size="lg"
          onClick={(event) => openDrawer(null, event.currentTarget)}
        >
          <PlusIcon aria-hidden />
          新增提醒
        </Button>
        <Button
          size="lg"
          variant="outline"
          onClick={(event) => openTemplates("choose", event.currentTarget)}
        >
          <LayoutTemplateIcon aria-hidden />
          使用模板
        </Button>
      </div>
      <LineLinkHint items={items} />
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
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <Button
              onClick={(event) => openTemplates("starter", event.currentTarget)}
            >
              用 Starter Pack 快速開始
            </Button>
            <Button
              variant="outline"
              onClick={(event) => openDrawer(null, event.currentTarget)}
            >
              手動新增第一筆提醒
            </Button>
          </div>
        </div>
      ) : (
        <>
          <ReminderFilterBar
            statusRef={statusFilterRef}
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id={`${id}-${group.status}`}
                  className="flex items-baseline gap-2 text-lg font-semibold"
                >
                  {STATUS_FILTER_LABELS[group.status]}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    {group.items.length} 項
                  </span>
                </h2>
                {group.status === "needs_setup" && (
                  <Button
                    ref={setupButtonRef}
                    variant="outline"
                    onClick={(event) => startWalkthrough(event.currentTarget)}
                  >
                    逐項設定
                  </Button>
                )}
              </div>
              <ul className="flex flex-col gap-3">
                {group.items.map((item) => (
                  <ReminderRow
                    key={item.id}
                    item={item}
                    today={today}
                    onView={openDetails}
                    onEdit={openDrawer}
                    onComplete={complete}
                    onLifecycleChange={(id, action) =>
                      action === "change" ? focus.keepPlace(id) : focus.goTo(id)
                    }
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
      <TemplatesDialog
        open={templates.open}
        session={templates.session}
        entry={templates.entry}
        onClose={closeTemplates}
        onCreated={showBatchResult}
        onPickTemplate={pickTemplate}
        onReturnFocus={returnFocusFromTemplates}
      />
      <ReminderDrawer
        open={drawer.open}
        session={drawer.session}
        item={drawer.item}
        prefill={drawer.prefill}
        walkthrough={
          walkthrough.step && { ...walkthrough.step, onSkip: walkthrough.next }
        }
        categories={categories}
        onClose={() => {
          stopWalkthrough();
          closeDrawer();
        }}
        onSaved={(saved) => {
          // Saved or not set up yet, the walkthrough goes on (US-22-AC6).
          if (walkthrough.step) return walkthrough.next();
          closeDrawer();
          setHiddenSave(matchesFilters(saved, filters) ? null : saved);
        }}
        onReturnFocus={() => {
          if (afterDrawerRef.current === "walkthrough") {
            afterDrawerRef.current = "opener";
            returnFocusFromWalkthrough();
            return;
          }
          const opener = openerRef.current;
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
