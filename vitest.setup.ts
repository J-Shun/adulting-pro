import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// We don't enable Vitest globals, so Testing Library can't register its
// automatic cleanup. Unmount rendered components after every test ourselves.
afterEach(() => {
  cleanup();
});

// jsdom has no layout and no matchMedia. Answer "no match" (the phone
// layout); a test that needs the wide layout replaces it with vi.spyOn.
if (typeof window !== "undefined") {
  window.matchMedia ??= (query: string) =>
    Object.assign(new EventTarget(), {
      media: query,
      matches: false,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
    });

  // Nor pointer capture, which Radix asks about on every click on a toast.
  Element.prototype.hasPointerCapture ??= () => false;
}
