// Response shapes of the reminders API, shared by the Route Handlers and the
// client. Type-only: nothing here reaches a bundle.
import type { maintenanceItems, maintenanceLogs } from "@/db/schema";
import type { ItemStatus } from "@/lib/date";

type MaintenanceItem = typeof maintenanceItems.$inferSelect;
type MaintenanceLog = typeof maintenanceLogs.$inferSelect;

/**
 * One reminder as the API returns it. Status is computed on every read
 * (never stored); timestamps arrive as ISO strings after JSON.
 */
export type ReminderDto = Pick<
  MaintenanceItem,
  | "id"
  | "title"
  | "category"
  | "note"
  | "kind"
  | "recurrenceMode"
  | "intervalValue"
  | "intervalUnit"
  | "nextDueDate"
  | "anchorDay"
  | "leadDays"
  | "digestEnabled"
  | "lifecycle"
> & {
  createdAt: string;
  updatedAt: string;
  status: ItemStatus;
  // Whether the "complete" button works (PRD 5.4, canComplete).
  canComplete: boolean;
};

/** One completion in an item's history. Undo refers to it by `id`. */
export type ReminderLogDto = Pick<
  MaintenanceLog,
  "id" | "completedOn" | "dueBefore" | "dueAfter"
>;

/** GET /api/reminders */
export interface ListRemindersResponse {
  items: ReminderDto[];
}

/** POST /api/reminders, PATCH /api/reminders/[id], …/undo */
export interface ReminderResponse {
  item: ReminderDto;
}

/** POST /api/reminders/[id]/complete */
export interface CompleteReminderResponse {
  item: ReminderDto;
  log: ReminderLogDto;
}

/** GET /api/reminders/[id]/logs */
export interface ReminderLogsResponse {
  /** Latest first. */
  logs: ReminderLogDto[];
  // Whether the first log can be undone (see ReminderDetailResponse). The
  // others never can.
  canUndo: boolean;
}

/** GET /api/reminders/[id] */
export interface ReminderDetailResponse {
  item: ReminderDto;
  latestLog: ReminderLogDto | null;
  // Whether `latestLog` can be undone: false once the item has been edited,
  // disabled or reopened since.
  canUndo: boolean;
}
