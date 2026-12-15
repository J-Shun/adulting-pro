// Zod schema for PATCH /api/me/settings, shared by the Route Handler and the
// settings page. Client bundles load it: no server imports.
import { z } from "zod";

import { LEAD_DAYS_OPTIONS } from "@/features/reminders/schemas";

/**
 * Either setting, or both. An empty body is refused: a request that changes
 * nothing is a bug on the client, not something to answer with 200.
 */
export const updateSettingsSchema = z
  .strictObject({
    leadDaysDefault: z.literal(LEAD_DAYS_OPTIONS, {
      error: "請從選項中選擇提前天數",
    }),
    emailPaused: z.boolean({ error: "請選擇是否暫停全部 Email" }),
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, {
    error: "請至少修改一項設定",
  });

export type UpdateSettingsInput = z.input<typeof updateSettingsSchema>;
export type SettingsPatch = z.output<typeof updateSettingsSchema>;
