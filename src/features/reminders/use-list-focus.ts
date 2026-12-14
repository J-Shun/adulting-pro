import { useLayoutEffect, useRef, type RefObject } from "react";

import type { ReminderDto } from "./types";

function rowOf(container: HTMLElement | null, id: string) {
  return container?.querySelector<HTMLElement>(`[data-reminder-row="${id}"]`);
}

const idOf = (row: Element | null | undefined) =>
  row instanceof HTMLElement ? row.dataset.reminderRow : undefined;

type Plan =
  | { type: "go_to"; id: string }
  | { type: "keep_place"; row: HTMLElement; neighbours: string[] };

/**
 * Looks after the focus when a reminder moves to another group: its row is
 * removed there and a new one appears elsewhere, so the browser drops the
 * focus. Call one of the functions just before the list changes.
 *
 * The focus goes to a title, not to a button, so pressing Enter once too
 * often does nothing.
 */
export function useListFocus(
  containerRef: RefObject<HTMLElement | null>,
  fallbackRef: RefObject<HTMLElement | null>,
  items: ReminderDto[] | undefined,
) {
  const planRef = useRef<Plan>(null);
  // Where the focus should go once an open drawer lets go of it.
  const placeRef = useRef<string[]>(null);

  function focusFirst(ids: string[]) {
    for (const id of ids) {
      const title = rowOf(containerRef.current, id)?.querySelector("h3");
      if (title) {
        title.focus();
        return;
      }
    }
    fallbackRef.current?.focus();
  }

  useLayoutEffect(() => {
    const plan = planRef.current;
    planRef.current = null;
    if (plan === null) return;

    if (plan.type === "go_to") {
      focusFirst([plan.id]);
      return;
    }
    // Still in the same group: the row, and the focus in it, are untouched.
    if (plan.row.isConnected) return;
    // A drawer that is closing moves the focus once more at the very end.
    placeRef.current = plan.neighbours;
    // Leave the focus alone where the user, or an open drawer, has it.
    if (document.activeElement === document.body) focusFirst(plan.neighbours);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the list changes; focusFirst only reads refs
  }, [items]);

  return {
    /** If the row moves away, focus the next one, or else the previous. */
    keepPlace(id: string) {
      const row = rowOf(containerRef.current, id);
      if (!row) return;
      planRef.current = {
        type: "keep_place",
        row,
        neighbours: [
          idOf(row.nextElementSibling),
          idOf(row.previousElementSibling),
        ].filter((neighbour) => neighbour !== undefined),
      };
    },
    /** Focus this row, wherever it ends up. */
    goTo(id: string) {
      planRef.current = { type: "go_to", id };
    },
    /**
     * For a drawer that has closed: focus the place keepPlace noted since it
     * was opened. False if there is none.
     */
    returnToPlace(): boolean {
      const place = placeRef.current;
      placeRef.current = null;
      if (place === null) return false;
      focusFirst(place);
      return true;
    },
    /** For a panel that has closed: focus this row now, if it is there. */
    focusTitle(id: string) {
      focusFirst([id]);
    },
    /** For a panel that opens: what happened before is of no interest. */
    forgetPlace() {
      placeRef.current = null;
    },
  };
}
