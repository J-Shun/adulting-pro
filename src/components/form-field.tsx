import { CircleAlertIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

import { Label } from "@/components/ui/label";

/** Put these on the input so it is tied to its label, hint and error. */
export interface ControlProps {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
}

/** A labelled input with an optional hint, and its error below (icon + text). */
export function FormField({
  label,
  hint,
  error,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  children: (control: ControlProps) => ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean);

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        "aria-invalid": error !== undefined,
        "aria-describedby": describedBy.join(" ") || undefined,
      })}
      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}

export function FieldError({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) {
  return (
    <p id={id} className="flex items-start gap-1 text-sm text-destructive">
      <CircleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}

/** Radio buttons as one group, each with an optional explanation. */
export function RadioField({
  legend,
  error,
  options,
  inputProps,
}: {
  legend: string;
  error?: string;
  options: readonly { value: string; label: string; hint?: string }[];
  /** Shared by every radio, such as the result of register(). */
  inputProps: React.ComponentProps<"input">;
}) {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <fieldset
      className="flex flex-col gap-2"
      aria-describedby={error ? errorId : undefined}
    >
      <legend className="mb-2 text-sm leading-none font-medium">
        {legend}
      </legend>
      {options.map(({ value, label, hint }) => (
        <div key={value} className="flex items-start gap-2 text-sm">
          <input
            {...inputProps}
            type="radio"
            id={`${id}-${value}`}
            value={value}
            // Radios do not support aria-invalid; this marks them for focus.
            data-invalid={error !== undefined || undefined}
            aria-describedby={hint ? `${id}-${value}-hint` : undefined}
            className="mt-0.5 size-4 shrink-0 accent-primary"
          />
          <div>
            <label htmlFor={`${id}-${value}`}>{label}</label>
            {hint && (
              <p id={`${id}-${value}-hint`} className="text-muted-foreground">
                {hint}
              </p>
            )}
          </div>
        </div>
      ))}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </fieldset>
  );
}
