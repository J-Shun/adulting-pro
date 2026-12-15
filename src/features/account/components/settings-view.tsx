"use client";

import { useIsMutating, useQuery } from "@tanstack/react-query";
import { CircleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";

import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { LEAD_DAYS_LABELS } from "@/features/reminders/labels";
import { LEAD_DAYS_OPTIONS } from "@/features/reminders/schemas";
import { errorMessage } from "@/lib/api/client";
import { todayInTaipei } from "@/lib/date";

import { accountKeys, settingsQuery } from "../api";
import type { SettingsResponse } from "../types";
import { useUpdateSettings } from "../use-update-settings";
import { LastDigestStatus } from "./last-digest-status";
import { SettingsSkeleton } from "./settings-skeleton";

/** /settings below its heading: email digest, about, account (UI spec 4.6). */
export function SettingsView() {
  const { data, error, isFetching, refetch } = useQuery(settingsQuery);

  if (data === undefined) {
    if (error === null) return <SettingsSkeleton />;
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-xl border p-4"
      >
        <p className="flex items-start gap-2">
          <CircleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          設定沒有載入：{errorMessage(error)}
        </p>
        <Button
          variant="outline"
          onClick={() => void refetch()}
          disabled={isFetching}
        >
          再試一次
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <EmailSection settings={data} />
      <Section title="關於">
        <p>
          <Link
            href="/about"
            className="underline underline-offset-4 hover:text-foreground"
          >
            產品用途與資料使用原則
          </Link>
        </p>
      </Section>
      <Section title="帳號">
        <dl className="flex flex-col gap-1">
          <dt className="text-sm text-muted-foreground">Google 帳號</dt>
          <dd>
            {data.name}
            <span className="block text-sm text-muted-foreground">
              {data.email}
            </span>
          </dd>
        </dl>
        <p className="text-sm text-muted-foreground">
          登出後會清除這台裝置上的個人資料；已儲存的緊急手冊會保留。
        </p>
        <div>
          <SignOutButton />
        </div>
      </Section>
    </div>
  );
}

function EmailSection({ settings }: { settings: SettingsResponse }) {
  const update = useUpdateSettings();
  // Wait for a change to be saved before the next, so they cannot cross.
  const saving =
    useIsMutating({ mutationKey: accountKeys.settingsChanges() }) > 0;
  const pauseHintId = useId();

  function changeLeadDays(value: string) {
    const days = LEAD_DAYS_OPTIONS.find((option) => String(option) === value);
    if (days !== undefined) update.mutate({ leadDaysDefault: days });
  }

  return (
    <Section title="Email 每日摘要">
      <dl className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <dt className="text-sm text-muted-foreground">寄送信箱</dt>
          <dd>
            {settings.email}
            <span className="block text-sm text-muted-foreground">
              通知信只會寄到你登入用的 Google 信箱，無法更改。
            </span>
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-sm text-muted-foreground">最近一次寄送</dt>
          <dd>
            <LastDigestStatus
              lastDigest={settings.lastDigest}
              today={todayInTaipei()}
            />
          </dd>
        </div>
      </dl>

      <FormField
        label="預設提前天數"
        hint="提醒沒有自己設定提前天數時，就用這個值判斷「即將到期」和寄送提醒。"
      >
        {(control) => (
          <NativeSelect
            {...control}
            value={String(settings.leadDaysDefault)}
            onChange={(event) => changeLeadDays(event.target.value)}
            disabled={saving}
            className="w-full sm:w-60"
          >
            {LEAD_DAYS_OPTIONS.map((days) => (
              <NativeSelectOption key={days} value={days}>
                {LEAD_DAYS_LABELS[days]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </FormField>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-4">
          <span id={`${pauseHintId}-label`} className="text-sm font-medium">
            暫停全部 Email
          </span>
          <Switch
            checked={settings.emailPaused}
            disabled={saving}
            labelledBy={`${pauseHintId}-label`}
            describedBy={pauseHintId}
            onChange={(emailPaused) => update.mutate({ emailPaused })}
          />
        </div>
        <p id={pauseHintId} className="text-sm text-muted-foreground">
          {settings.emailPaused
            ? "暫停中：不會寄任何摘要信，站內狀態照常顯示。"
            : "單一提醒的 Email 可以在編輯提醒時關閉。"}
        </p>
      </div>

      <p className="text-sm text-muted-foreground">
        每天早上 8～9
        點之間，彙整當天需要提醒的項目（到期前的提前天數當天、到期當天、逾期第 1
        天、逾期第 8 天，之後不再寄信），並附上 3
        天內到期預告；沒有需要提醒的項目就不寄信。
      </p>
    </Section>
  );
}

/** An on/off button: role switch, so it reads as "on" or "off". */
function Switch({
  checked,
  disabled,
  labelledBy,
  describedBy,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  labelledBy: string;
  describedBy: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent bg-input transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 aria-checked:bg-primary"
    >
      <span
        aria-hidden
        className="block size-5 rounded-full bg-background shadow transition-transform data-[on=true]:translate-x-5"
        data-on={checked}
      />
    </button>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 rounded-xl border p-4 md:p-6"
    >
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}
