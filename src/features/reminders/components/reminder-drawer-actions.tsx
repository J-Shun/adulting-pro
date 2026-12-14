import { useId, type ReactNode } from "react";

import type { ReminderDto } from "../types";
import type {
  CompleteVariables,
  UndoVariables,
} from "../use-complete-reminder";
import { CompleteActions } from "./complete-actions";
import { ReminderHistory } from "./reminder-history";

/**
 * What can be done with a stored reminder besides editing it, below the form
 * in the drawer (UI spec 4.2).
 */
export function ReminderDrawerActions({
  item,
  leadDaysDefault,
  unsaved,
  saving,
  onComplete,
  onUndo,
}: {
  item: ReminderDto;
  leadDaysDefault: number;
  /** The form has changes that these actions would throw away. */
  unsaved: boolean;
  saving: boolean;
  onComplete: (variables: CompleteVariables) => void;
  onUndo: (variables: UndoVariables) => void;
}) {
  const locked = unsaved || saving;

  return (
    <div className="flex flex-col gap-6 border-t pt-5">
      <p role="status" className="text-sm font-medium empty:hidden">
        {unsaved && "有未儲存的變更，請先儲存或取消，才能使用下方的操作。"}
      </p>
      {item.lifecycle === "active" && (
        <Section title="標記完成">
          <CompleteActions
            item={item}
            leadDaysDefault={leadDaysDefault}
            disabled={locked}
            onComplete={onComplete}
          />
        </Section>
      )}
      <Section title="完成歷史">
        <ReminderHistory
          item={item}
          disabled={locked}
          onUndo={(log) => onUndo({ item, log })}
        />
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col items-start gap-2">
      <h3 id={id} className="text-sm font-medium">
        {title}
      </h3>
      {children}
    </section>
  );
}
