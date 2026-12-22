// The daily digest job (PRD 7). One run:
//
//   1. record: for each user with at least one node today, create today's
//      digest and its digest_nodes in one transaction. A digest that already
//      exists is left as it is, so its content never changes after it is
//      created and a rerun records nothing new.
//   2. send: every digest of today still pending is built into a LINE
//      message right before it is pushed, from the items as they are now.
//      Nodes whose item was dealt with since (completed, rescheduled,
//      disabled, taken off the digest, deleted) are left out. When nothing
//      is left, or the user paused the digest, unlinked LINE or blocked the
//      Official Account, the digest is marked skipped and never sent; an
//      account being deleted is left alone. Accepted and skipped digests are
//      never sent again; a failed send stays pending, so a later run (or the
//      retry job) sends the digest again with the same retry key. Once LINE
//      says the monthly quota is used up, the run pushes nothing more.
//
// Time budget: the function hosting a run is stopped at a hard limit
// (maxDuration, 300 s on Vercel Hobby). A run starts a digest's send only
// while one whole send (every attempt and wait) still fits before the
// deadline; the digests it has no time for are left pending for the retry
// job, which marks them failed instead. Up to SEND_CONCURRENCY digests are
// sent at once, so a LINE outage holds up fewer users.
//
// The retry job (runDigestRetry, 03:00 UTC) does step 2 only: it records
// nothing, because a node missed by the morning run is never sent (PRD 7).
// A digest it still cannot send is marked failed, which the signed-in user
// sees as a notice, and is never tried again.
//
// Safe to run again the same day, and the two jobs may overlap: the UNIQUE
// keys on digests (user_id, digest_date) and digest_nodes (item_id,
// due_date, node) make every write a no-op the second time, every status
// change applies only to a digest still pending, and every attempt at one
// digest uses its own retry_key, so LINE delivers it once.
import "server-only";

import { and, asc, eq, gte, isNotNull, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";

import { db } from "@/db";
import {
  digestNodes,
  digests,
  lineLinks,
  maintenanceItems,
  user,
} from "@/db/schema";
import {
  addDays,
  computeStatus,
  todayInTaipei,
  type CalendarDay,
} from "@/lib/date";

import {
  digestNodesFor,
  upcomingPreview,
  type DigestItem,
  type PlannedNode,
} from "./plan";
import {
  isRetryable,
  QuotaExceededError,
  SenderNotConfiguredError,
  type DigestMessage,
  type DigestMessageItem,
  type DigestSender,
  type SendOptions,
} from "./sender";

/** The last day a node can fire after the due date: overdue_8 (d = −8). */
const LAST_OVERDUE_NODE = 8;

/** How much of a provider error is kept in digests.last_error. */
const MAX_ERROR_LENGTH = 500;

/** last_error of a digest the retry run had no time left to send. */
export const OUT_OF_TIME = "not sent: the retry run ran out of time";

/** Attempts at one digest within one run (PRD 7). */
export const MAX_SEND_ATTEMPTS = 3;

/**
 * The wait before the 2nd and 3rd attempt. Short, so a run with many users
 * stays well within the function's time limit; the retry job covers longer
 * outages.
 */
export const RETRY_DELAYS_MS = [500, 1500] as const;

/**
 * Time kept free before the deadline when a send starts: more than one
 * digest's worst case (3 attempts of up to 10 s each, plus the waits), with
 * room left for the database writes after it.
 */
export const SEND_RESERVE_MS = 60_000;

/** Digests being sent at the same time. */
export const SEND_CONCURRENCY = 5;

/** The time now, in ms since the epoch. Tests pass a fake clock. */
export type Clock = () => number;

/**
 * When a run must be done by: `seconds` (the route's maxDuration) after
 * `startedAt`, in ms since the epoch.
 */
export function deadlineAfter(
  seconds: number,
  startedAt: number = Date.now(),
): number {
  return startedAt + seconds * 1000;
}

/** How one run may spend its time; every field has a default. */
export interface RunLimits {
  /** Waits between attempts; tests pass one that does not wait. */
  sleep?: Sleep;
  /** When the hosting function is stopped, in ms; none by default. */
  deadline?: number;
  clock?: Clock;
  /** Digests sent at once; SEND_CONCURRENCY by default. */
  concurrency?: number;
}

/** Waits `ms` milliseconds. Tests pass one that does not wait. */
export type Sleep = (ms: number) => Promise<void>;

const sleepFor: Sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

export interface RecordResult {
  digestsCreated: number;
  nodesCreated: number;
  /** Users whose digest could not be recorded; a rerun tries them again. */
  errors: number;
}

export interface SendResult {
  /** Digests the sender accepted in this run. */
  sent: number;
  /**
   * Digests whose send failed in this run. They stay pending, except in the
   * retry run, which marks them failed.
   */
  failed: number;
  /**
   * Digests marked skipped: nothing left to tell, or the user paused the
   * digest, unlinked LINE or blocked the Official Account.
   */
  skipped: number;
  /** Pending digests left alone because the account is being deleted. */
  held: number;
  /**
   * Digests not tried because the run was running out of time. They stay
   * pending for the retry job, except in the retry run, which marks them
   * failed.
   */
  outOfTime: number;
}

export type DigestRunResult = { date: CalendarDay } & RecordResult & SendResult;

export type DigestRetryResult = { date: CalendarDay } & SendResult;

/** Runs the whole job for the Taipei day of `now`. */
export async function runDigest({
  now = new Date(),
  sender,
  ...limits
}: {
  now?: Date;
  sender: DigestSender;
} & RunLimits): Promise<DigestRunResult> {
  const today = todayInTaipei(now);
  const recorded = await recordDigests(today);
  const sent = await sendPendingDigests(today, sender, limits);
  return { date: today, ...recorded, ...sent };
}

/**
 * The retry job for the Taipei day of `now`: sends today's digests that are
 * still pending, and marks failed the ones it cannot send. Records nothing.
 */
export async function runDigestRetry({
  now = new Date(),
  sender,
  ...limits
}: {
  now?: Date;
  sender: DigestSender;
} & RunLimits): Promise<DigestRetryResult> {
  const today = todayInTaipei(now);
  const sent = await sendPendingDigests(today, sender, {
    ...limits,
    lastTry: true,
  });
  return { date: today, ...sent };
}

// ---------------------------------------------------------------------------
// 1. Record
// ---------------------------------------------------------------------------

type EvaluatedItem = DigestItem & {
  userId: string;
  title: string;
};

/**
 * The items the digest looks at on `today`: active, in the digest, with a due
 * date, of users who have not paused the daily digest, are not being
 * deleted, and have linked LINE and follow the Official Account (PRD 7.2).
 * Unlinked or blocking users get no digest, and so no failure notice.
 * Items more than 8 days overdue are left out: they can hit no node and are
 * not in the preview. With `userId`, only that user's items.
 */
function loadEvaluatedItems(
  today: CalendarDay,
  userId?: string,
): Promise<EvaluatedItem[]> {
  return db
    .select({
      id: maintenanceItems.id,
      userId: maintenanceItems.userId,
      title: maintenanceItems.title,
      kind: maintenanceItems.kind,
      recurrenceMode: maintenanceItems.recurrenceMode,
      intervalValue: maintenanceItems.intervalValue,
      intervalUnit: maintenanceItems.intervalUnit,
      nextDueDate: maintenanceItems.nextDueDate,
      anchorDay: maintenanceItems.anchorDay,
      leadDays: maintenanceItems.leadDays,
      lifecycle: maintenanceItems.lifecycle,
      digestEnabled: maintenanceItems.digestEnabled,
    })
    .from(maintenanceItems)
    .innerJoin(user, eq(user.id, maintenanceItems.userId))
    .innerJoin(lineLinks, eq(lineLinks.userId, maintenanceItems.userId))
    .where(
      and(
        eq(lineLinks.isFriend, true),
        userId === undefined ? undefined : eq(maintenanceItems.userId, userId),
        eq(user.status, "active"),
        eq(user.digestPaused, false),
        eq(maintenanceItems.lifecycle, "active"),
        eq(maintenanceItems.digestEnabled, true),
        isNotNull(maintenanceItems.nextDueDate),
        gte(maintenanceItems.nextDueDate, addDays(today, -LAST_OVERDUE_NODE)),
      ),
    );
}

/** Creates today's digests and their nodes. */
export async function recordDigests(today: CalendarDay): Promise<RecordResult> {
  const byUser = new Map<string, EvaluatedItem[]>();
  for (const item of await loadEvaluatedItems(today)) {
    const items = byUser.get(item.userId) ?? [];
    items.push(item);
    byUser.set(item.userId, items);
  }

  const result: RecordResult = {
    digestsCreated: 0,
    nodesCreated: 0,
    errors: 0,
  };
  for (const [userId, items] of byUser) {
    const nodes = digestNodesFor(items, today);
    if (nodes.length === 0) continue;
    try {
      const created = await recordUserDigest(userId, today, nodes);
      if (created > 0) {
        result.digestsCreated += 1;
        result.nodesCreated += created;
      }
    } catch (error) {
      // One user's failure (such as an item deleted mid-run) must not stop
      // the others. Only the id is logged: no reminder content.
      console.error(`digest: recording failed for user ${userId}`, error);
      result.errors += 1;
    }
  }
  return result;
}

/**
 * Creates the user's digest for `today` with `nodes`, in one transaction.
 * Returns how many nodes were written: 0 when the digest already existed
 * (it is never added to) or when every node was already sent in an earlier
 * digest, in which case no digest is kept either.
 */
async function recordUserDigest(
  userId: string,
  today: CalendarDay,
  nodes: PlannedNode[],
): Promise<number> {
  return db.transaction(async (tx) => {
    const [digest] = await tx
      .insert(digests)
      .values({ userId, digestDate: today })
      .onConflictDoNothing({ target: [digests.userId, digests.digestDate] })
      .returning({ id: digests.id });
    if (!digest) return 0;

    const inserted = await tx
      .insert(digestNodes)
      .values(nodes.map((node) => ({ digestId: digest.id, ...node })))
      .onConflictDoNothing({
        target: [digestNodes.itemId, digestNodes.dueDate, digestNodes.node],
      })
      .returning({ id: digestNodes.id });

    // Nothing new to tell: no digest means no message.
    if (inserted.length === 0) {
      await tx.delete(digests).where(eq(digests.id, digest.id));
    }
    return inserted.length;
  });
}

// ---------------------------------------------------------------------------
// 2. Send
// ---------------------------------------------------------------------------

/**
 * Sends every pending digest of `today` through `sender`, up to
 * `concurrency` at once, in the order they were recorded, trying each up
 * to MAX_SEND_ATTEMPTS times while the failure is worth retrying. With
 * `lastTry`, a digest that still fails is marked failed instead of staying
 * pending; one that failed only because no sender is configured stays
 * pending, as nothing was really tried.
 *
 * A send starts only while SEND_RESERVE_MS are left before `deadline`.
 * After that, the remaining digests are still checked (and skipped or held
 * as usual) but not sent: they stay pending, or with `lastTry` are marked
 * failed, so the user sees the notice.
 *
 * Once the monthly quota is used up, no more sends start, as the answer
 * would be the same: those digests count as failed with 0 attempts. Sends
 * already under way then (at most `concurrency - 1`) finish on their own;
 * LINE does not count a refused push against the quota.
 */
export async function sendPendingDigests(
  today: CalendarDay,
  sender: DigestSender,
  {
    sleep = sleepFor,
    deadline = Infinity,
    clock = Date.now,
    concurrency = SEND_CONCURRENCY,
    lastTry = false,
  }: RunLimits & { lastTry?: boolean } = {},
): Promise<SendResult> {
  const pending = await db
    .select({
      id: digests.id,
      userId: digests.userId,
      retryKey: digests.retryKey,
    })
    .from(digests)
    .where(and(eq(digests.digestDate, today), eq(digests.status, "pending")))
    .orderBy(asc(digests.createdAt), asc(digests.id));

  const result: SendResult = {
    sent: 0,
    failed: 0,
    skipped: 0,
    held: 0,
    outOfTime: 0,
  };
  let quotaError: QuotaExceededError | null = null;

  async function handle(digest: (typeof pending)[number]): Promise<void> {
    // Built right before sending, so whatever changed since the digest was
    // recorded (account, pause, LINE link, the items) is caught here.
    const built = await buildMessage(digest.id, digest.userId, today);
    if (built.kind === "hold") {
      result.held += 1;
      return;
    }
    if (built.kind === "skip") {
      if (await updatePending(digest.id, { status: "skipped" })) {
        result.skipped += 1;
      }
      return;
    }

    if (clock() + SEND_RESERVE_MS > deadline) {
      const settled =
        !lastTry ||
        (await updatePending(digest.id, {
          status: "failed",
          lastError: OUT_OF_TIME,
        }));
      if (settled) result.outOfTime += 1;
      return;
    }

    const outcome: SendOutcome = quotaError
      ? { ok: false, attempts: 0, error: quotaError }
      : await sendWithRetries(
          sender,
          built.message,
          { retryKey: digest.retryKey },
          sleep,
        );
    if (outcome.ok) {
      const updated = await updatePending(digest.id, {
        status: "accepted",
        attempts: sqlIncrement(outcome.attempts),
        providerMessageId: outcome.providerMessageId,
        lastError: null,
      });
      if (updated) result.sent += 1;
      return;
    }
    if (outcome.attempts > 0) {
      console.error(
        `digest: sending failed for digest ${digest.id}`,
        outcome.error,
      );
    }
    if (outcome.error instanceof QuotaExceededError) {
      quotaError = outcome.error;
    }
    const giveUp =
      lastTry && !(outcome.error instanceof SenderNotConfiguredError);
    const updated = await updatePending(digest.id, {
      ...(giveUp && { status: "failed" as const }),
      attempts: sqlIncrement(outcome.attempts),
      lastError: errorText(outcome.error),
    });
    if (updated) result.failed += 1;
  }

  // Each worker takes the next digest in line until none is left, so at
  // most `concurrency` are under way and each digest is handled once.
  // JavaScript runs one callback at a time, so `next++` needs no lock.
  let next = 0;
  async function worker(): Promise<void> {
    while (next < pending.length) {
      await handle(pending[next++]!);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, pending.length) }, worker),
  );

  if (result.outOfTime > 0) {
    // Counts only: never who, or what.
    console.warn(
      `digest: ran out of time; ${result.outOfTime} digest(s) ${
        lastTry ? "marked failed" : "left for the retry job"
      }`,
    );
  }
  return result;
}

type SendOutcome = { attempts: number } & (
  { ok: true; providerMessageId: string | null } | { ok: false; error: unknown }
);

/**
 * Sends one digest, trying again after a short wait while the failure is
 * worth retrying. Every attempt uses the same message and retry key, so
 * LINE never delivers two copies.
 */
async function sendWithRetries(
  sender: DigestSender,
  message: DigestMessage,
  options: SendOptions,
  sleep: Sleep,
): Promise<SendOutcome> {
  for (let attempts = 1; ; attempts += 1) {
    try {
      const { providerMessageId } = await sender.send(message, options);
      return { ok: true, attempts, providerMessageId };
    } catch (error) {
      if (attempts >= MAX_SEND_ATTEMPTS || !isRetryable(error)) {
        return { ok: false, attempts, error };
      }
      await sleep(RETRY_DELAYS_MS[attempts - 1]!);
    }
  }
}

type BuiltMessage =
  | { kind: "send"; message: DigestMessage }
  /** Nothing to send, now or later: mark the digest skipped. */
  | { kind: "skip" }
  /** The account is being deleted: leave the digest for the deletion. */
  | { kind: "hold" };

/**
 * The message for one digest, from the items as they are now. A node is left
 * out when its item no longer waits on that due date: completed or
 * rescheduled (an undo restores the date, and the node counts again),
 * disabled, taken off the digest, or deleted (its node went with it).
 */
async function buildMessage(
  digestId: string,
  userId: string,
  today: CalendarDay,
): Promise<BuiltMessage> {
  const [owner] = await db
    .select({
      status: user.status,
      digestPaused: user.digestPaused,
      lineUserId: lineLinks.lineUserId,
      isFriend: lineLinks.isFriend,
    })
    .from(user)
    .leftJoin(lineLinks, eq(lineLinks.userId, user.id))
    .where(eq(user.id, userId));
  if (!owner || owner.status !== "active") return { kind: "hold" };
  if (owner.digestPaused || !owner.lineUserId || !owner.isFriend) {
    return { kind: "skip" };
  }

  const nodes = await db
    .select({
      node: digestNodes.node,
      dueDate: digestNodes.dueDate,
      item: maintenanceItems,
    })
    .from(digestNodes)
    .innerJoin(maintenanceItems, eq(maintenanceItems.id, digestNodes.itemId))
    .where(eq(digestNodes.digestId, digestId))
    .orderBy(asc(digestNodes.dueDate), asc(maintenanceItems.title));
  const current = nodes.filter(
    ({ dueDate, item }) =>
      item.lifecycle === "active" &&
      item.digestEnabled &&
      item.nextDueDate === dueDate,
  );
  if (current.length === 0) return { kind: "skip" };

  const inToday = new Set(current.map(({ item }) => item.id));
  const upcoming = upcomingPreview(
    await loadEvaluatedItems(today, userId),
    today,
    inToday,
  );

  const toMessageItem = (
    item: EvaluatedItem | typeof maintenanceItems.$inferSelect,
    dueDate: CalendarDay,
  ): DigestMessageItem => ({
    itemId: item.id,
    title: item.title,
    dueDate,
    status: computeStatus(item, today),
  });

  const message: DigestMessage = {
    to: owner.lineUserId,
    digestDate: today,
    today: current.map(({ node, dueDate, item }) => ({
      ...toMessageItem(item, dueDate),
      node,
    })),
    upcoming: upcoming.map((item) => toMessageItem(item, item.nextDueDate!)),
  };
  return { kind: "send", message };
}

/**
 * Updates a digest only while it is still pending, so a run that overlaps
 * another never changes a digest the other already settled (such as
 * marking failed one that was just accepted). Returns whether it did.
 */
async function updatePending(
  digestId: string,
  values: PgUpdateSetSource<typeof digests>,
): Promise<boolean> {
  const updated = await db
    .update(digests)
    .set(values)
    .where(and(eq(digests.id, digestId), eq(digests.status, "pending")))
    .returning({ id: digests.id });
  return updated.length > 0;
}

function sqlIncrement(by: number) {
  return sql`${digests.attempts} + ${by}`;
}

function errorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.slice(0, MAX_ERROR_LENGTH);
}
