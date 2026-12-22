/**
 * Better Auth comes back with ?error=<code> when a sign-in did not finish
 * (onAPIError in src/lib/auth.ts). The code comes from the address, which
 * anyone can write, so it is never shown.
 */
export async function UnfinishedSignIn({
  searchParams,
}: Pick<PageProps<"/auth">, "searchParams">) {
  const { error } = await searchParams;
  if (error === undefined) return null;
  return (
    <p
      role="alert"
      className="rounded-lg bg-status-overdue-surface px-4 py-3 text-status-overdue"
    >
      登入沒有完成，請再試一次。
    </p>
  );
}
