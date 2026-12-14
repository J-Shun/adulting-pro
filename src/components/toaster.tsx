"use client";

import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";

import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast";

/** How long a toast stays, not counting the time it is paused. */
export const TOAST_DURATION = 5_000;

export interface ToastMessage {
  /** An error stays until the user closes it. */
  type: "success" | "error";
  title: string;
  description?: string;
  /** A button; pressing it also closes the toast. */
  action?: { label: string; onClick: () => void };
}

interface ToastList {
  toasts: (ToastMessage & { id: number })[];
  nextId: number;
  /** Changes when a toast appears after there were none. */
  batch: number;
}

const ToastContext = createContext<((message: ToastMessage) => void) | null>(
  null,
);

/** Returns the function that shows a toast. It never changes. */
export function useToast() {
  const show = useContext(ToastContext);
  if (show === null) throw new Error("useToast needs a <Toaster> above it");
  return show;
}

/**
 * Shows toasts on top of `children` (UI spec 5). Radix counts down, pauses
 * all toasts while the pointer or the focus is on one, announces them, and
 * lets F8 move the focus there.
 */
export function Toaster({ children }: { children: ReactNode }) {
  const [{ toasts, batch }, setList] = useState<ToastList>({
    toasts: [],
    nextId: 0,
    batch: 0,
  });

  const show = useCallback((message: ToastMessage) => {
    setList(({ toasts, nextId, batch }) => ({
      toasts: [...toasts, { ...message, id: nextId }],
      nextId: nextId + 1,
      batch: toasts.length === 0 ? batch + 1 : batch,
    }));
  }, []);

  const remove = (id: number) =>
    setList((list) => ({
      ...list,
      toasts: list.toasts.filter((toast) => toast.id !== id),
    }));

  return (
    <ToastContext value={show}>
      {children}
      {/* Radix remembers "paused" when the last toast is closed while the
          pointer is on it, and the next one would never go away. The key
          starts it afresh. */}
      <ToastProvider key={batch} label="通知" duration={TOAST_DURATION}>
        {toasts.map(({ id, type, title, description, action }) => {
          const Icon = type === "error" ? CircleAlertIcon : CircleCheckIcon;
          return (
            <Toast
              key={id}
              // "background" is what makes Radix announce politely.
              type="background"
              duration={type === "error" ? Infinity : undefined}
              onOpenChange={(open) => !open && remove(id)}
            >
              <Icon
                aria-hidden
                className={
                  type === "error"
                    ? "size-5 shrink-0 text-destructive"
                    : "size-5 shrink-0 text-status-completed"
                }
              />
              <div className="min-w-0 flex-1">
                <ToastTitle>{title}</ToastTitle>
                {description && (
                  <ToastDescription>{description}</ToastDescription>
                )}
              </div>
              {action && (
                <ToastAction altText={action.label} onClick={action.onClick}>
                  {action.label}
                </ToastAction>
              )}
              <ToastClose />
            </Toast>
          );
        })}
        <ToastViewport label="通知（{hotkey}）" />
      </ToastProvider>
    </ToastContext>
  );
}
