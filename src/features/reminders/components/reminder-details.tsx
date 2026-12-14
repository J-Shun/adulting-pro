"use client";

import { cn } from "cn";
import { useId, type ReactNode } from "react";

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useMediaQuery } from "@/hooks/use-media-query";
import { formatFullDate } from "@/lib/date-format";
import { splitLinks } from "@/lib/links";

import { leadDaysLabel, scheduleSummary } from "../labels";
import type { ReminderDto } from "../types";
import { useIsChanging, type UndoVariables } from "../use-complete-reminder";
import { ReminderHistory } from "./reminder-history";
import { StatusBadge } from "./status-badge";

/**
 * A reminder to read: its note and its completions (UI spec 4.2). Changing
 * it happens elsewhere, except for undoing the latest completion.
 */
export function ReminderDetails({
  open,
  item,
  leadDaysDefault,
  onClose,
  onUndo,
  onReturnFocus,
}: {
  open: boolean;
  /** Null until the first one is opened. Stays while the panel closes. */
  item: ReminderDto | null;
  leadDaysDefault: number;
  onClose: () => void;
  /** Closes the panel: it would keep the focus away from the toast. */
  onUndo: (variables: UndoVariables) => void;
  /** Called once the panel is gone, to put the focus back on the page. */
  onReturnFocus: () => void;
}) {
  const wide = useMediaQuery("(min-width: 48rem)");

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      {item !== null && (
        <SheetContent
          side={wide ? "right" : "bottom"}
          className={cn(
            "gap-0 outline-none",
            wide
              ? "data-[side=right]:w-full data-[side=right]:sm:max-w-md"
              : "max-h-[90dvh] rounded-t-xl",
          )}
          // The title says it all; without this, Radix asks for a description.
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            // The panel itself, not the first link in the note: a second
            // Enter would open that.
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          onCloseAutoFocus={(event) => {
            // As in ReminderDrawer: any row can open it.
            event.preventDefault();
            onReturnFocus();
          }}
        >
          <SheetHeader className="items-start gap-2 pr-12">
            <SheetTitle className="wrap-anywhere">{item.title}</SheetTitle>
            <StatusBadge status={item.status} />
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pb-6">
            <Facts item={item} leadDaysDefault={leadDaysDefault} />
            {item.note !== null && (
              <Section title="備註">
                <Note text={item.note} />
              </Section>
            )}
            <Section title="完成歷史">
              <History item={item} onUndo={onUndo} />
            </Section>
          </div>
        </SheetContent>
      )}
    </Sheet>
  );
}

function Facts({
  item,
  leadDaysDefault,
}: {
  item: ReminderDto;
  leadDaysDefault: number;
}) {
  const facts = [
    [
      "到期日",
      item.nextDueDate === null ? "尚未設定" : formatFullDate(item.nextDueDate),
    ],
    ["週期", scheduleSummary(item)],
    [
      "提前提醒",
      item.leadDays === null
        ? `沿用全域（目前 ${leadDaysLabel(leadDaysDefault)}）`
        : leadDaysLabel(item.leadDays),
    ],
    ["分類", item.category],
  ] as const;

  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
      {facts.map(
        ([name, value]) =>
          value !== null && (
            <div key={name} className="col-span-2 grid grid-cols-subgrid">
              <dt className="text-muted-foreground">{name}</dt>
              <dd className="wrap-anywhere">{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

/** Plain text with its line breaks; only web addresses become links. */
function Note({ text }: { text: string }) {
  return (
    <p className="wrap-anywhere whitespace-pre-line">
      {splitLinks(text).map(({ text, href }, i) =>
        href === undefined ? (
          text
        ) : (
          <a
            key={i}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-sm text-primary underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {text}
            <span className="sr-only">（在新分頁開啟）</span>
          </a>
        ),
      )}
    </p>
  );
}

function History({
  item,
  onUndo,
}: {
  item: ReminderDto;
  onUndo: (variables: UndoVariables) => void;
}) {
  const changing = useIsChanging(item.id);
  return (
    <ReminderHistory
      item={item}
      disabled={changing}
      onUndo={(log) => onUndo({ item, log })}
    />
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col items-start gap-2">
      <h3 id={id} className="font-medium">
        {title}
      </h3>
      {children}
    </section>
  );
}
