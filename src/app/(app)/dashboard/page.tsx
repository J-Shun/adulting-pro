import type { Metadata } from "next";
import { Suspense } from "react";

import { SignOutButton } from "@/features/auth/sign-out-button";
import { ReminderListSkeleton } from "@/features/reminders/components/reminder-list-skeleton";
import { RemindersView } from "@/features/reminders/components/reminders-view";
import { getCurrentUser } from "@/lib/session";

// The specs call this page the dashboard; users see it as "提醒", the one
// place for their reminders (UI spec 2.2).
export const metadata: Metadata = {
  title: "提醒",
};

// The heading is part of the static shell. Everything that needs the session
// streams in behind Suspense, with the same skeleton the list itself shows
// while it loads, so the two waits look like one.
export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 md:px-6 md:py-12">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">提醒</h1>
        {/* Moves to /settings once that page exists (UI spec 4.6). */}
        <SignOutButton />
      </div>
      <Suspense fallback={<ReminderListSkeleton />}>
        <Reminders />
      </Suspense>
    </main>
  );
}

async function Reminders() {
  // Redirects to /auth when there is no valid session.
  const { leadDaysDefault, welcomeSeen } = await getCurrentUser();

  return (
    <RemindersView
      leadDaysDefault={leadDaysDefault}
      showWelcome={!welcomeSeen}
    />
  );
}
