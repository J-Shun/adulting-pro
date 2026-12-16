import type { Metadata } from "next";
import { Suspense } from "react";

import { DeleteAccountProgress } from "@/features/account/components/delete-account-progress";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "刪除帳號",
};

// Google sends the browser back here after the user signed in again to
// delete the account (user flow 8). Not linked from anywhere else.
export default function DeleteAccountPage({
  searchParams,
}: PageProps<"/settings/delete-account">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8 md:px-6 md:py-12">
      <h1 className="text-3xl font-semibold tracking-tight">刪除帳號</h1>
      <Suspense
        fallback={
          <p role="status" className="text-muted-foreground">
            正在刪除帳號…
          </p>
        }
      >
        <Deletion searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Deletion({
  searchParams,
}: Pick<PageProps<"/settings/delete-account">, "searchParams">) {
  // Redirects to /auth when there is no valid session.
  await getCurrentUser();
  const { google } = await searchParams;
  return <DeleteAccountProgress googleFailed={google === "failed"} />;
}
