// Settings shared by the test server (playwright.config.ts) and the test
// process (fake Google sign-in, database checks). None of these is a real
// secret: they exist only for the throwaway E2E server and database.

export const E2E_PORT = 3100;
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;

/** Separate from the integration tests' adulting_pro_test. */
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/adulting_pro_e2e";

/**
 * Signs the session cookies. The fake Google sign-in signs them in the test
 * process, so both sides must use the same value.
 */
export const E2E_AUTH_SECRET = "e2e-only-secret-not-used-anywhere-else-000";

/**
 * Environment of the test server. Every variable the app reads is set here:
 * Next.js never lets .env.local override a variable that is already set,
 * even to "", so a developer's real Resend key or database cannot leak in.
 */
export const E2E_SERVER_ENV = {
  DATABASE_URL: E2E_DATABASE_URL,
  BETTER_AUTH_SECRET: E2E_AUTH_SECRET,
  BETTER_AUTH_URL: E2E_BASE_URL,
  // Better Auth only needs them to build Google's sign-in URL; the browser
  // never reaches Google (see ./fake-google.ts).
  GOOGLE_CLIENT_ID: "e2e-google-client-id",
  GOOGLE_CLIENT_SECRET: "e2e-google-client-secret",
  // Empty: no email is ever sent (src/lib/digest/resend-sender.ts).
  RESEND_API_KEY: "",
  EMAIL_FROM: "",
  APP_URL: E2E_BASE_URL,
  // Empty: the cron routes refuse every request.
  CRON_SECRET: "",
};
