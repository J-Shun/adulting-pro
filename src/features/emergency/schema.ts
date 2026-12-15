// The shape of the handbooks in src/content/emergency. They are written by
// hand, so the rules here are the ones a person could get wrong.
import { z } from "zod";

import { calendarDaySchema } from "@/features/reminders/schemas";
import { todayInTaipei } from "@/lib/date";

const text = z.string().trim().min(1);

// Frontmatter values are read as text; numbers are written as digits only.
const positiveInt = z
  .string()
  .regex(/^[1-9]\d*$/, { error: "Use a whole number from 1 up" })
  .transform(Number);

/** The frontmatter of a handbook (PRD 8), keys as written in the file. */
export const frontmatterSchema = z.strictObject({
  // Goes up by one whenever the steps change.
  version: positiveInt,
  region: text,
  source_url: z.url({ protocol: /^https$/ }),
  verified_at: calendarDaySchema.refine((day) => day <= todayInTaipei(), {
    error: "The verification date is in the future",
  }),
  // Place on the handbook list, from 1.
  order: positiveInt,
});

/** A run of text, bold when it is a key point. */
export type TextPart = { text: string; strong: boolean };

/** One action: a single sentence. A key action has bold text in it. */
export type Action = { parts: TextPart[]; key: boolean };

export type Step = { title: string; actions: Action[] };

export type Handbook = {
  /** The file name, used in the URL: /emergency/{slug}. */
  slug: string;
  title: string;
  /** Paragraphs before the first step. */
  intro: TextPart[][];
  steps: Step[];
  version: number;
  region: string;
  sourceUrl: string;
  verifiedAt: string;
  order: number;
};
