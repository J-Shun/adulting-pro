import type { Metadata } from "next";
import { Suspense } from "react";

import { ReminderListSkeleton } from "@/features/reminders/components/reminder-list-skeleton";
import { RemindersView } from "@/features/reminders/components/reminders-view";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "提醒",
};

// The heading is part of the static shell. Everything that needs the session
// streams in behind Suspense, with the same skeleton the list itself shows
// while it loads, so the two waits look like one.
export default function RemindersPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 md:px-6 md:py-12">
      <h1 className="text-3xl font-semibold tracking-tight">提醒</h1>
      <Suspense fallback={<ReminderListSkeleton />}>
        <RemindersSection />
      </Suspense>
    </main>
  );
}

async function RemindersSection() {
  // Redirects to /auth when there is no valid session.
  const { leadDaysDefault } = await getCurrentUser();

  return <RemindersView leadDaysDefault={leadDaysDefault} />;
}
