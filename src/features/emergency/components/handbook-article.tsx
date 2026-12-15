import { TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useId } from "react";

import type { Handbook, Step, TextPart } from "../schema";
import { HandbookFacts } from "./handbook-facts";

/**
 * Shown on every handbook right under its sources and verification date, so
 * no handbook file can leave it out (UI spec 4.4).
 */
export const DISCLAIMER =
  "本手冊依上列官方資料整理，僅供一般參考；法規以主管機關最新公告為準。";

/**
 * One handbook as numbered step cards, one sentence per action, key points
 * in bold with an icon (UI spec 4.4). The step numbers are part of each
 * heading, so a screen reader announces them when jumping between headings
 * (US-18-AC4).
 */
export function HandbookArticle({ handbook }: { handbook: Handbook }) {
  return (
    <article className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href="/emergency"
          className="self-start rounded-sm text-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          所有緊急手冊
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">
          {handbook.title}
        </h1>
        <HandbookFacts handbook={handbook} withSources />
        <p className="text-sm text-muted-foreground">{DISCLAIMER}</p>
      </div>

      {handbook.intro.map((paragraph, index) => (
        <p key={index} className="text-lg leading-relaxed">
          <RichText parts={paragraph} />
        </p>
      ))}

      <ol className="flex flex-col gap-4">
        {handbook.steps.map((step, index) => (
          <li key={index}>
            <StepCard step={step} number={index + 1} />
          </li>
        ))}
      </ol>
    </article>
  );
}

function StepCard({ step, number }: { step: Step; number: number }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-xl border bg-card p-4 md:p-5"
    >
      <h2
        id={id}
        className="flex flex-wrap items-baseline gap-x-3 text-xl font-semibold"
      >
        <span className="rounded-full bg-primary px-3 py-0.5 text-base text-primary-foreground">
          步驟 {number}
        </span>
        <span className="sr-only">：</span>
        {step.title}
      </h2>
      <ul className="flex flex-col gap-2 text-lg leading-relaxed">
        {step.actions.map(({ parts, key }, index) =>
          key ? (
            <li key={index} className="flex gap-2">
              <TriangleAlertIcon
                aria-hidden
                className="mt-1.5 size-5 shrink-0 text-destructive"
              />
              <span>
                <span className="sr-only">重點：</span>
                <RichText parts={parts} />
              </span>
            </li>
          ) : (
            <li key={index} className="flex gap-2">
              <span
                aria-hidden
                className="mx-[0.4375rem] mt-3 size-1.5 shrink-0 rounded-full bg-foreground"
              />
              <span>
                <RichText parts={parts} />
              </span>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

function RichText({ parts }: { parts: TextPart[] }) {
  return parts.map(({ text, strong }, index) =>
    strong ? <strong key={index}>{text}</strong> : text,
  );
}
