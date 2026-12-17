"use client";

import { useIsMutating, useQuery } from "@tanstack/react-query";
import { CircleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { errorMessage } from "@/lib/api/client";
import { todayInTaipei } from "@/lib/date";

import { accountKeys, settingsQuery } from "../api";
import type { SettingsResponse } from "../types";
import { useUpdateSettings } from "../use-update-settings";
import { DeleteAccountDialog } from "./delete-account-dialog";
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
          登出後會清除這台裝置上的個人資料。
        </p>
        <div>
          <SignOutButton />
        </div>
        <div className="flex flex-col gap-2 border-t pt-4">
          <p className="text-sm text-muted-foreground">
            刪除帳號會刪除你在這裡的所有資料，無法復原。
          </p>
          <div>
            <DeleteAccountDialog email={data.email} />
          </div>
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

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-4">
          <span id={`${pauseHintId}-label`} className="text-sm font-medium">
            暫停全部 Email
          </span>
          <Switch
            checked={settings.digestPaused}
            disabled={saving}
            labelledBy={`${pauseHintId}-label`}
            describedBy={pauseHintId}
            onChange={(digestPaused) => update.mutate({ digestPaused })}
          />
        </div>
        <p id={pauseHintId} className="text-sm text-muted-foreground">
          {settings.digestPaused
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
      className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent bg-input transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring disabled:opacity-50 aria-checked:bg-primary"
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
