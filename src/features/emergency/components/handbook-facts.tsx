import { formatFullDate } from "@/lib/date-format";

import type { Handbook } from "../schema";

/**
 * Where a handbook applies and how current it is (US-18-AC3). The list
 * leaves the sources out (UI spec 4.4); the handbook itself shows them.
 */
export function HandbookFacts({
  handbook: { region, verifiedAt, version, sources },
  withSources = false,
}: {
  handbook: Handbook;
  withSources?: boolean;
}) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
      <dt className="text-muted-foreground">地區</dt>
      <dd>{region}</dd>
      <dt className="text-muted-foreground">查證日期</dt>
      <dd>{formatFullDate(verifiedAt)}</dd>
      <dt className="text-muted-foreground">版本</dt>
      <dd>v{version}</dd>
      {withSources && (
        <>
          <dt className="text-muted-foreground">來源</dt>
          <dd className="min-w-0">
            <ul className="flex flex-col gap-1">
              {sources.map(({ name, url }) => (
                <li key={url}>
                  <a
                    href={url}
                    className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {name}
                  </a>
                </li>
              ))}
            </ul>
          </dd>
        </>
      )}
    </dl>
  );
}
