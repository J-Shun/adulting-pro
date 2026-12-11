// Response shapes of the reminders API, shared by the Route Handlers and the
// client. Type-only: nothing here reaches a bundle.
import type { maintenanceItems } from "@/db/schema";
import type { ItemStatus } from "@/lib/date";

type MaintenanceItem = typeof maintenanceItems.$inferSelect;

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
  | "emailEnabled"
  | "lifecycle"
> & {
  createdAt: string;
  updatedAt: string;
  status: ItemStatus;
  // Whether the "complete" button works (PRD 5.4, canComplete).
  canComplete: boolean;
};

/** GET /api/reminders */
export interface ListRemindersResponse {
  items: ReminderDto[];
}

/** POST /api/reminders, GET/PATCH /api/reminders/[id] */
export interface ReminderResponse {
  item: ReminderDto;
}
