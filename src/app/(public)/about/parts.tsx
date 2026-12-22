// Building blocks of the about page.
import { ChevronDownIcon, type LucideIcon } from "lucide-react";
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
