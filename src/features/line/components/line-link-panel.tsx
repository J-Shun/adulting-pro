"use client";

import {
  CircleAlertIcon,
  CircleCheckIcon,
  ExternalLinkIcon,
  LinkIcon,
  UnlinkIcon,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import type { LineLinkStatus } from "@/features/account/types";
import { formatFullDate } from "@/lib/date-format";
import { cn } from "@/lib/utils";

import { LINE_LINK_PATH } from "../api";
import type { LineLinkResult } from "../link-result";
import { UnlinkLineDialog } from "./unlink-line-dialog";

/** Why linking failed, after "LINE 沒有連結". */
const FAILURE_REASON: Record<Exclude<LineLinkResult, "linked">, string> = {
  cancelled: "你在 LINE 取消了授權。",
  expired: "連結逾時，請在 10 分鐘內、用同一個瀏覽器完成。",
  failed: "LINE 的驗證沒有通過。",
  taken:
    "這個 LINE 已連結到另一個帳號。請改用其他 LINE，或先從那個帳號解除連結。",
  unavailable: "目前無法連結 LINE，請稍後再試。",
};

/**
 * The LINE link in three states, each with an icon and text (UI spec 4.6),
 * and the failure of the attempt that just returned from LINE, if any.
 */
export function LineLinkPanel({
  line,
  addFriendUrl,
  failure,
}: {
  line: LineLinkStatus;
  addFriendUrl: string | null;
  /** How the last attempt failed; shown until the page is left. */
  failure?: Exclude<LineLinkResult, "linked">;
}) {
  return (
    <div className="flex flex-col gap-3">
      {failure !== undefined && (
        <div
          role="alert"
          className="flex flex-col items-start gap-2 rounded-lg border border-destructive/40 p-3"
        >
          <StatusLine icon={CircleAlertIcon} failed>
            <span className="font-medium">LINE 沒有連結</span>
            <span className="block">{FAILURE_REASON[failure]}</span>
          </StatusLine>
          <Button asChild variant="outline">
            {/* A page navigation, not next/link: the browser goes to LINE. */}
            <a href={LINE_LINK_PATH}>再試一次</a>
          </Button>
        </div>
      )}

      {line.status === "unlinked" && (
        <>
          <StatusLine icon={UnlinkIcon}>
            尚未連結 LINE，不會收到每日摘要
          </StatusLine>
          {failure === undefined && (
            <div className="flex flex-col items-start gap-1.5">
              <Button asChild>
                <a href={LINE_LINK_PATH}>
                  <LinkIcon aria-hidden />
                  連結 LINE
                </a>
              </Button>
              <p className="text-sm text-muted-foreground">
                摘要會留在你的 LINE 聊天紀錄裡；隨時可以解除連結。
              </p>
            </div>
          )}
        </>
      )}

      {line.status === "linked" && (
        <>
          <StatusLine icon={CircleCheckIcon}>
            已連結 LINE
            <span className="block text-sm text-muted-foreground">
              連結日期：{formatFullDate(line.linkedOn)}
            </span>
          </StatusLine>
          <div>
            <UnlinkLineDialog />
          </div>
        </>
      )}

      {line.status === "not_friend" && (
        <>
          <StatusLine icon={CircleAlertIcon} failed>
            尚未加入好友（或已封鎖），收不到每日摘要
          </StatusLine>
          <div className="flex flex-wrap items-center gap-3">
            {addFriendUrl !== null && (
              <Button asChild>
                <a
                  href={addFriendUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  加入官方帳號好友
                  <ExternalLinkIcon aria-hidden />
                  <span className="sr-only">（開啟 LINE）</span>
                </a>
              </Button>
            )}
            <UnlinkLineDialog />
          </div>
        </>
      )}
    </div>
  );
}

function StatusLine({
  icon: Icon,
  failed,
  children,
}: {
  icon: LucideIcon;
  failed?: boolean;
  children: ReactNode;
}) {
  return (
    <p className={cn("flex items-start gap-2", failed && "text-destructive")}>
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
