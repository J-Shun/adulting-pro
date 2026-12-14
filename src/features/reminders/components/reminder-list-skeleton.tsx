import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder rows while the reminders load. */
export function ReminderListSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">載入提醒中…</span>
      <div aria-hidden className="flex flex-col gap-3">
        {[0, 1, 2].map((row) => (
          <Skeleton key={row} className="h-24 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
