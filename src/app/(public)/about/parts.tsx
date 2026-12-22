// Building blocks of the about page.
import {
  ChevronDownIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react";
import { useId, type ReactNode } from "react";

export function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-2xl">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** A list item led by an icon. The icon only repeats what the text says. */
export function IconItem({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
        <Icon aria-hidden className="size-5" />
      </span>
      <div className="min-w-0">{children}</div>
    </li>
  );
}

/**
 * Details most readers can skip, closed at first. Never put a warning in
 * here (US-21-AC6): what cannot be undone has to be read without a click.
 */
export function MoreDetails({
  summary,
  children,
}: {
  summary: string;
  children: ReactNode;
}) {
  return (
    <details className="group rounded-xl border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        {summary}
        <ChevronDownIcon
          aria-hidden
          className="size-5 shrink-0 text-muted-foreground group-open:rotate-180"
        />
      </summary>
      <div className="flex flex-col gap-3 px-4 pb-4 text-muted-foreground">
        {children}
      </div>
    </details>
  );
}

/** Numbered steps joined by a line. */
export function Steps({
  steps,
}: {
  steps: readonly { title: string; text: string }[];
}) {
  return (
    <ol className="flex flex-col">
      {steps.map(({ title, text }, index) => (
        <li key={title} className="group flex gap-3">
          <div aria-hidden className="flex flex-col items-center">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent font-heading text-accent-foreground">
              {index + 1}
            </span>
            <span className="w-0.5 flex-1 bg-border group-last:hidden" />
          </div>
          <div className="min-w-0 pb-6 group-last:pb-0">
            <p className="pt-0.5 font-semibold">{title}</p>
            <p className="text-muted-foreground">{text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Something that cannot be undone: always in view, never in MoreDetails. */
export function Warning({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-3 rounded-xl bg-status-overdue-surface px-4 py-3 text-status-overdue">
      <TriangleAlertIcon aria-hidden className="mt-1 size-5 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
