import {
  CalendarPlusIcon,
  CircleCheckIcon,
  SettingsIcon,
  type LucideIcon,
} from "lucide-react";

import { SETUP_LABELS } from "../labels";
import type { TemplateSetup } from "../to-reminder";

const ICONS: Record<TemplateSetup, LucideIcon> = {
  ready: CircleCheckIcon,
  needs_date: CalendarPlusIcon,
  needs_schedule: SettingsIcon,
};

/** What is left to do once the template is created, as icon and text. */
export function SetupTag({ setup, id }: { setup: TemplateSetup; id?: string }) {
  const Icon = ICONS[setup];
  return (
    <span
      id={id}
      className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-normal whitespace-nowrap text-muted-foreground"
    >
      <Icon aria-hidden className="size-3.5" />
      {SETUP_LABELS[setup]}
    </span>
  );
}
