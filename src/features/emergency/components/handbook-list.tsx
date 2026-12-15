import Link from "next/link";
import { useId } from "react";

import type { Handbook } from "../schema";
import { HandbookFacts } from "./handbook-facts";

/** Every handbook with its region, verification date and version. */
export function HandbookList({
  handbooks,
}: {
  handbooks: readonly Handbook[];
}) {
  return (
    <ul className="flex flex-col gap-3">
      {handbooks.map((handbook) => (
        <li key={handbook.slug}>
          <HandbookCard handbook={handbook} />
        </li>
      ))}
    </ul>
  );
}

function HandbookCard({ handbook }: { handbook: Handbook }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="relative flex flex-col gap-3 rounded-xl border bg-card p-4 focus-within:ring-3 focus-within:ring-ring/50 hover:bg-muted/50 md:p-5"
    >
      <h2 id={id} className="text-xl font-semibold">
        {/* The ::after stretches the link over the whole card. */}
        <Link
          href={`/emergency/${handbook.slug}`}
          className="outline-none after:absolute after:inset-0 after:rounded-xl"
        >
          {handbook.title}
        </Link>
      </h2>
      <HandbookFacts handbook={handbook} />
    </section>
  );
}
