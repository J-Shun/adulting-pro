import type { Metadata } from "next";
import { Suspense } from "react";

import { SettingsSkeleton } from "@/features/account/components/settings-skeleton";
import { SettingsView } from "@/features/account/components/settings-view";
import { isLineLinkResult } from "@/features/line/link-result";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "設定",
};

// The heading is part of the static shell. The session check streams in
// behind Suspense with the same skeleton the settings show while they load.
export default function SettingsPage({ searchParams }: PageProps<"/settings">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 md:px-6 md:py-12">
      <h1 className="text-3xl font-semibold tracking-tight">設定</h1>
      <Suspense fallback={<SettingsSkeleton />}>
        <Settings searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Settings({
  searchParams,
}: {
  searchParams: PageProps<"/settings">["searchParams"];
}) {
  // Redirects to /auth when there is no valid session. The settings
  // themselves load in the browser, into the same cache the dashboard reads.
  await getCurrentUser();
  // ?line=<result>: back from LINE (/api/line/callback). Anything else in
  // the address is ignored.
  const { line } = await searchParams;
  return (
    <SettingsView lineResult={isLineLinkResult(line) ? line : undefined} />
  );
}
