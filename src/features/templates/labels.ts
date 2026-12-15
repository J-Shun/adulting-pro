import type { TemplateSetup } from "./to-reminder";

/** The tag next to a template: what is left to do once it is created. */
export const SETUP_LABELS: Record<TemplateSetup, string> = {
  ready: "已設定好",
  needs_date: "只差日期",
  needs_schedule: "需自行設定",
};

/** What each tag means, for the confirmation screen (PRD 6.2). */
export const SETUP_EXPLANATIONS: Record<TemplateSetup, string> = {
  ready: "報稅這類固定事項，建立後會直接設定好。",
  needs_date: "已有預設週期，建立後補上日期即可。",
  needs_schedule:
    "保費、房租、汽機車保養等週期因人而異，週期與日期都要自己設定。",
};
