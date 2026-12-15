"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId, useRef, type SubmitEvent } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";

import { FieldError, FormField, RadioField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ApiClientError, errorMessage } from "@/lib/api/client";
import { todayInTaipei } from "@/lib/date";
import { formatFullDate } from "@/lib/date-format";

import {
  EMPTY_FORM,
  formValuesOf,
  nextDueFromLastCompleted,
  reminderFormSchemaFor,
  usesLastCompleted,
  type ReminderFormValues,
} from "../form";
import { LEAD_DAYS_LABELS, leadDaysLabel } from "../labels";
import {
  INTERVAL_MAX,
  INTERVAL_UNIT_LABELS,
  INTERVAL_UNITS,
  LEAD_DAYS_OPTIONS,
  type ReminderValues,
} from "../schemas";
import type { ReminderDto } from "../types";

const KIND_OPTIONS = [
  { value: "one_time", label: "單次" },
  { value: "recurring", label: "週期" },
] as const;

const MODE_OPTIONS = [
  {
    value: "fixed_due_date",
    label: "依原到期日推算",
    hint: "適合房租、保費等固定繳費日。",
  },
  {
    value: "completion_based",
    label: "依實際完成日推算",
    hint: "適合洗冷氣、換濾芯等做完才開始算下一次的事項。",
  },
] as const;

const DUE_SOURCE_OPTIONS = [
  { value: "next_due_date", label: "直接填下一次到期日" },
  { value: "last_completed", label: "改填上次完成日，自動換算" },
] as const;

/** What saving would set the next due date to, updated while typing. */
function lastCompletedPreview(values: ReminderFormValues): string {
  if (values.lastCompletedOn === "") {
    return values.nextDueDate === ""
      ? "填入日期後，這裡會顯示下一次到期日。"
      : `留空會維持目前的下一次到期日：${formatFullDate(values.nextDueDate)}`;
  }
  const next = nextDueFromLastCompleted(values);
  return next === null
    ? "填好週期後，這裡會顯示下一次到期日。"
    : `下一次到期日：${formatFullDate(next)}`;
}

const DATE_FIELDS = ["nextDueDate", "lastCompletedOn"] as const;

// A half-typed date ("2026/02/--") reads as "", the same as no date, and
// would be saved as "not set yet". The browser does know the difference, so
// hand the schema something it rejects with its usual date message.
function withIncompleteDates(
  values: ReminderFormValues,
  form: HTMLFormElement | null,
): ReminderFormValues {
  const result = { ...values };
  for (const name of DATE_FIELDS) {
    const input = form?.elements.namedItem(name);
    if (input instanceof HTMLInputElement && input.validity.badInput) {
      result[name] = "incomplete";
    }
  }
  return result;
}

export interface ReminderFormProps {
  /** The reminder to edit, or null for a new one. */
  item: ReminderDto | null;
  /** For a new one: values to start with, such as a template's. */
  prefill?: ReminderValues | null;
  leadDaysDefault: number;
  /** Categories already in use, offered as suggestions. */
  categories: string[];
  /** Rejects with an ApiClientError, which the form shows. */
  onSave: (values: ReminderValues) => Promise<unknown>;
  onCancel: () => void;
  cancelLabel?: string;
  /** While setting items up one by one: leave this one as it is. */
  onSkip?: () => void;
}

/** The one form for creating and editing reminders (UI spec 4.2). */
export function ReminderForm({
  item,
  prefill = null,
  leadDaysDefault,
  categories,
  onSave,
  onCancel,
  cancelLabel = "取消",
  onSkip,
}: ReminderFormProps) {
  const formId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const categoryListId = useId();

  // Built per validation, so "today" is right even if the form stays open
  // past midnight.
  const resolver: Resolver<ReminderFormValues, unknown, ReminderValues> = (
    values,
    context,
    options,
  ) =>
    zodResolver(reminderFormSchemaFor(todayInTaipei()))(
      withIncompleteDates(values, formRef.current),
      context,
      options,
    );

  const start = item ?? prefill;
  const { control, formState, handleSubmit, register, setError } = useForm({
    resolver,
    defaultValues: start === null ? EMPTY_FORM : formValuesOf(start),
    // Handled below: the built-in version goes by registration order, which
    // puts fields that appeared later (the interval) last.
    shouldFocusError: false,
  });
  const { errors, isSubmitting, submitCount } = formState;
  const values = useWatch({ control }) as ReminderFormValues;
  const recurring = values.kind === "recurring";

  // After a failed submit, whether the form or the server objected, move to
  // the first problem in the order it appears on screen.
  useEffect(() => {
    if (submitCount === 0) return;
    rootRef.current
      ?.querySelector<HTMLElement>(
        '[aria-invalid="true"], [data-invalid], [data-form-error]',
      )
      ?.focus();
  }, [submitCount]);

  function showServerError(error: unknown, submitted: ReminderFormValues) {
    if (!(error instanceof ApiClientError)) {
      setError("root", { message: errorMessage(error) });
      return;
    }

    const { fieldErrors = {}, formErrors = [] } = error.details;
    const elsewhere = [...formErrors];
    for (const [field, [message]] of Object.entries(fieldErrors)) {
      if (message === undefined) continue;
      const name =
        field === "nextDueDate" && usesLastCompleted(submitted)
          ? "lastCompletedOn"
          : field;
      if (formRef.current?.elements.namedItem(name)) {
        setError(name as keyof ReminderFormValues, { message });
      } else {
        // The field is not on screen (an interval on a one-time item).
        elsewhere.push(message);
      }
    }
    if (elsewhere.length > 0 || Object.keys(fieldErrors).length === 0) {
      setError("root", { message: elsewhere.join("；") || error.message });
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    void handleSubmit(async (reminder) => {
      try {
        await onSave(reminder);
      } catch (error) {
        showServerError(error, values);
      }
    })(event);
  }

  return (
    <div ref={rootRef} className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4">
        <form
          id={formId}
          ref={formRef}
          onSubmit={submit}
          noValidate
          className="flex flex-col gap-5"
        >
          <FormField label="名稱（必填）" error={errors.title?.message}>
            {(control) => (
              <Input
                {...control}
                {...register("title")}
                aria-required
                autoComplete="off"
              />
            )}
          </FormField>

          <FormField label="分類" error={errors.category?.message}>
            {(control) => (
              <>
                <Input
                  {...control}
                  {...register("category")}
                  list={categoryListId}
                  autoComplete="off"
                  placeholder="例如：居家、交通"
                />
                <datalist id={categoryListId}>
                  {categories.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </>
            )}
          </FormField>

          <RadioField
            legend="類型"
            options={KIND_OPTIONS}
            error={errors.kind?.message}
            inputProps={register("kind")}
          />

          {recurring && (
            <>
              <div className="grid grid-cols-2 items-start gap-3">
                <FormField label="每隔" error={errors.intervalValue?.message}>
                  {(control) => (
                    <Input
                      {...control}
                      {...register("intervalValue")}
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder={`1–${INTERVAL_MAX[values.intervalUnit]}`}
                    />
                  )}
                </FormField>
                <FormField label="單位" error={errors.intervalUnit?.message}>
                  {(control) => (
                    <NativeSelect
                      {...control}
                      {...register("intervalUnit")}
                      className="w-full"
                    >
                      {INTERVAL_UNITS.map((unit) => (
                        <NativeSelectOption key={unit} value={unit}>
                          {INTERVAL_UNIT_LABELS[unit]}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  )}
                </FormField>
              </div>
              <RadioField
                legend="下一次怎麼算"
                options={MODE_OPTIONS}
                error={errors.recurrenceMode?.message}
                inputProps={register("recurrenceMode")}
              />
            </>
          )}

          {recurring && values.recurrenceMode === "completion_based" && (
            <RadioField
              legend="日期怎麼填"
              options={DUE_SOURCE_OPTIONS}
              error={errors.dueSource?.message}
              inputProps={register("dueSource")}
            />
          )}

          {usesLastCompleted(values) ? (
            <div className="flex flex-col gap-1.5">
              <FormField
                label="上次完成日"
                error={errors.lastCompletedOn?.message}
              >
                {(control) => (
                  <Input
                    {...control}
                    {...register("lastCompletedOn")}
                    type="date"
                    max={todayInTaipei()}
                  />
                )}
              </FormField>
              <p aria-live="polite" className="text-sm text-muted-foreground">
                {lastCompletedPreview(values)}
              </p>
            </div>
          ) : (
            <FormField
              label="下一次到期日"
              hint={
                recurring
                  ? "週期或日期可以先留空，補齊之前不會寄送提醒。"
                  : "可以先留空，補上日期之前不會寄送提醒。"
              }
              error={errors.nextDueDate?.message}
            >
              {(control) => (
                <Input {...control} {...register("nextDueDate")} type="date" />
              )}
            </FormField>
          )}

          <FormField label="提前提醒" error={errors.leadDays?.message}>
            {(control) => (
              <NativeSelect
                {...control}
                {...register("leadDays")}
                className="w-full"
              >
                <NativeSelectOption value="">
                  沿用全域（目前 {leadDaysLabel(leadDaysDefault)}）
                </NativeSelectOption>
                {LEAD_DAYS_OPTIONS.map((days) => (
                  <NativeSelectOption key={days} value={days}>
                    {LEAD_DAYS_LABELS[days]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </FormField>

          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              {...register("emailEnabled")}
              className="size-4 accent-primary"
            />
            用 Email 通知我
          </label>

          <FormField label="備註" error={errors.note?.message}>
            {(control) => <Textarea {...control} {...register("note")} />}
          </FormField>
        </form>
      </div>

      <div className="flex flex-col gap-3 border-t p-4">
        {errors.root && (
          <div role="alert" tabIndex={-1} data-form-error>
            <FieldError>{errors.root.message}</FieldError>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {onSkip && (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              className="me-auto"
              onClick={onSkip}
              disabled={isSubmitting}
            >
              跳過這項
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            {cancelLabel}
          </Button>
          <Button type="submit" form={formId} size="lg" disabled={isSubmitting}>
            {isSubmitting ? "儲存中…" : "儲存"}
          </Button>
        </div>
      </div>
    </div>
  );
}
