import { useId, type ReactNode } from "react";

import { FieldError } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api/client";

import type { ReminderDto } from "../types";
import type {
  CompleteVariables,
  UndoVariables,
} from "../use-complete-reminder";
import { useReminderLifecycle } from "../use-reminder-lifecycle";
import { CompleteActions } from "./complete-actions";
import { DeleteDialog } from "./delete-dialog";
import { EnablePopover } from "./enable-popover";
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
  onChange,
  onDone,
}: {
  item: ReminderDto;
  leadDaysDefault: number;
  /** The form has changes that these actions would throw away. */
  unsaved: boolean;
  saving: boolean;
  onComplete: (variables: CompleteVariables) => void;
  onUndo: (variables: UndoVariables) => void;
  /** Just before disabling, enabling or deleting shows in the list. */
  onChange: (id: string) => void;
  /** After one of those has worked. */
  onDone: () => void;
}) {
  const { disable, enable, remove } = useReminderLifecycle({
    onChange,
    onDone,
  });
  const busy = saving || disable.isPending;
  const locked = unsaved || busy;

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
      <Section title="其他操作">
        <div className="flex flex-wrap gap-2">
          {item.lifecycle === "active" ? (
            <Button
              variant="outline"
              disabled={locked}
              onClick={() => disable.mutate({ item })}
            >
              {disable.isPending ? "停用中…" : "停用"}
            </Button>
          ) : (
            <EnablePopover
              item={item}
              leadDaysDefault={leadDaysDefault}
              disabled={locked}
              pending={enable.isPending}
              error={enable.error ? errorMessage(enable.error) : undefined}
              onEnable={(nextDueDate) => enable.mutate({ item, nextDueDate })}
            />
          )}
          <DeleteDialog
            item={item}
            disabled={busy}
            pending={remove.isPending}
            error={remove.error ? errorMessage(remove.error) : undefined}
            onDelete={() => remove.mutate({ item })}
          />
        </div>
        {disable.error && (
          <div role="alert">
            <FieldError>{errorMessage(disable.error)}</FieldError>
          </div>
        )}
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
