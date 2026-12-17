import { beforeEach, describe, expect, it, vi } from "vitest";

// Better Auth needs Google credentials and a database; these tests only
// care about what session.ts does with the session it gets back.
const getSession = vi.hoisted(() => vi.fn());
const signOut = vi.hoisted(() => vi.fn());
vi.mock("./auth", () => ({ auth: { api: { getSession, signOut } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const {
  clearSessionCookie,
  getCurrentUser,
  getSessionUser,
  requireApiSignIn,
  requireApiUser,
} = await import("./session");

const session = {
  user: {
    id: "3f1c2a4e-8b7d-4c3e-9a1f-2b6d8e0c5a7b",
    name: "小明",
    email: "ming@example.test",
    digestPaused: false,
    welcomeSeenAt: null,
    image: null,
  },
  session: {
    token: "secret-token",
    ipAddress: "127.0.0.1",
    createdAt: new Date("2026-12-16T02:00:00Z"),
  },
};

const expectedUser = {
  id: session.user.id,
  name: "小明",
  email: "ming@example.test",
  welcomeSeen: false,
};

beforeEach(() => {
  getSession.mockReset();
  signOut.mockReset();
});

describe("getSessionUser", () => {
  it("returns only the fields the app needs", async () => {
    getSession.mockResolvedValue(session);

    expect(await getSessionUser()).toEqual(expectedUser);
  });

  it("says whether the welcome dialog has been shown", async () => {
    getSession.mockResolvedValue({
      ...session,
      user: { ...session.user, welcomeSeenAt: new Date("2026-12-01") },
    });

    expect(await getSessionUser()).toMatchObject({ welcomeSeen: true });
  });

  it("returns null without a session", async () => {
    getSession.mockResolvedValue(null);

    expect(await getSessionUser()).toBeNull();
  });
});

describe("getCurrentUser", () => {
  it("returns the signed-in user", async () => {
    getSession.mockResolvedValue(session);

    expect(await getCurrentUser()).toEqual(expectedUser);
  });

  it("redirects to /auth without a session", async () => {
    getSession.mockResolvedValue(null);

    await expect(getCurrentUser()).rejects.toMatchObject({
      digest: expect.stringContaining("/auth"),
    });
  });
});

describe("requireApiUser", () => {
  it("returns the signed-in user", async () => {
    getSession.mockResolvedValue(session);

    expect(await requireApiUser()).toEqual(expectedUser);
  });

  it("throws a 401 without a session", async () => {
    getSession.mockResolvedValue(null);

    await expect(requireApiUser()).rejects.toMatchObject({
      status: 401,
      code: "unauthorized",
    });
  });
});

describe("requireApiSignIn", () => {
  it("returns the user and when the session was created", async () => {
    getSession.mockResolvedValue(session);

    expect(await requireApiSignIn()).toEqual({
      user: expectedUser,
      signedInAt: new Date("2026-12-16T02:00:00Z"),
    });
  });

  it("throws a 401 without a session", async () => {
    getSession.mockResolvedValue(null);

    await expect(requireApiSignIn()).rejects.toMatchObject({ status: 401 });
  });
});

describe("clearSessionCookie", () => {
  it("signs out through Better Auth, which expires the cookie", async () => {
    await clearSessionCookie();

    expect(signOut).toHaveBeenCalledOnce();
  });
});
