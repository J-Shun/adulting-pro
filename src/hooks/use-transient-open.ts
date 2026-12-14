import { useLayoutEffect, useState } from "react";

/**
 * Open/closed state for a popover or dialog. Next.js hides a page on
 * navigation instead of unmounting it, so without this it would still be
 * open on the way back.
 */
export function useTransientOpen() {
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => () => setOpen(false), []);
  return [open, setOpen] as const;
}
