"use client";

import { cn } from "cn";
import { XIcon } from "lucide-react";
import { Toast as ToastPrimitive } from "radix-ui";
import * as React from "react";

import { Button } from "@/components/ui/button";

const ToastProvider = ToastPrimitive.Provider;

function ToastViewport({
  className,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.Viewport>) {
  return (
    <ToastPrimitive.Viewport
      data-slot="toast-viewport"
      className={cn(
        // Above the mobile tabs, and on top of an open drawer but clear of
        // its buttons at the bottom right.
        "fixed inset-x-0 bottom-16 z-60 mx-auto flex w-full max-w-md flex-col gap-2 p-4 outline-none md:bottom-0",
        className,
      )}
      {...props}
    />
  );
}

function Toast({
  className,
  style,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.Root>) {
  return (
    <ToastPrimitive.Root
      data-slot="toast"
      className={cn(
        "flex items-center gap-3 rounded-xl border bg-popover p-4 text-sm text-popover-foreground shadow-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-[swipe=move]:translate-x-(--radix-toast-swipe-move-x) data-open:animate-in data-open:fade-in-0 data-open:slide-in-from-bottom-4",
        className,
      )}
      // An open drawer turns off pointer events on the rest of the page.
      style={{ pointerEvents: "auto", ...style }}
      {...props}
    />
  );
}

function ToastTitle({
  className,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.Title>) {
  return (
    <ToastPrimitive.Title
      data-slot="toast-title"
      className={cn("font-medium wrap-anywhere", className)}
      {...props}
    />
  );
}

function ToastDescription({
  className,
  ...props
}: React.ComponentProps<typeof ToastPrimitive.Description>) {
  return (
    <ToastPrimitive.Description
      data-slot="toast-description"
      className={cn("wrap-anywhere text-muted-foreground", className)}
      {...props}
    />
  );
}

function ToastAction(
  props: React.ComponentProps<typeof ToastPrimitive.Action>,
) {
  return (
    <Button variant="outline" asChild>
      <ToastPrimitive.Action data-slot="toast-action" {...props} />
    </Button>
  );
}

function ToastClose(props: React.ComponentProps<typeof ToastPrimitive.Close>) {
  return (
    <Button variant="ghost" size="icon-sm" asChild>
      <ToastPrimitive.Close data-slot="toast-close" {...props}>
        <XIcon aria-hidden />
        <span className="sr-only">關閉通知</span>
      </ToastPrimitive.Close>
    </Button>
  );
}

export {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
};
