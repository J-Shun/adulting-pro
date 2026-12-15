import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder sections while the settings load. */
export function SettingsSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">載入設定中…</span>
      <div aria-hidden className="flex flex-col gap-6">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-32 rounded-xl" />
      </div>
    </div>
  );
}
