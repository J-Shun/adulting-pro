// The security headers from next.config.ts, on a static page, a dynamic
// page and an API response. Headers set there only show up on a running
// server, so this lives in E2E rather than a unit test.
import { expect, test } from "./support/test";

const expected = {
  "content-security-policy":
    "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy":
    "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  "strict-transport-security": "max-age=63072000",
};

for (const path of ["/emergency", "/auth", "/api/me/digest-alert"]) {
  test(`${path} sends the security headers`, async ({ request }) => {
    const response = await request.get(path, { maxRedirects: 0 });

    const headers = response.headers();
    for (const [name, value] of Object.entries(expected)) {
      expect(headers[name], name).toBe(value);
    }
    expect(headers["x-powered-by"]).toBeUndefined();
  });
}
