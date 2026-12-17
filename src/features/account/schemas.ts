// Zod schema for PATCH /api/me/settings, shared by the Route Handler and the
// settings page. Client bundles load it: no server imports.
import { z } from "zod";

/** Pausing or resuming the daily digest: the one setting the page changes. */
export const updateSettingsSchema = z.strictObject({
  digestPaused: z.boolean({ error: "請選擇是否暫停每日摘要" }),
});

export type UpdateSettingsInput = z.input<typeof updateSettingsSchema>;
export type SettingsPatch = z.output<typeof updateSettingsSchema>;
