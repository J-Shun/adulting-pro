// Mock API for component tests (MSW). Call mockApi() at the top of a test
// file, then describe the answers per test:
//
//   const api = mockApi();
//   api.use(http.get("/api/reminders", () => HttpResponse.json({ items })));
//
// A request without a handler fails with an error instead of reaching a network.
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll } from "vitest";

export function mockApi() {
  const server = setupServer();
  beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
  return server;
}
