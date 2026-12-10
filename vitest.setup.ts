import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// We don't enable Vitest globals, so Testing Library can't register its
// automatic cleanup. Unmount rendered components after every test ourselves.
afterEach(() => {
  cleanup();
});
