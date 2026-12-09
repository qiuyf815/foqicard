import { createHash } from "node:crypto";
import type { Request, Response } from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({
  createAdminSession: vi.fn(),
  deleteAdminSession: vi.fn(),
  deleteExpiredAdminSessions: vi.fn(),
  getAdminSessionByTokenHash: vi.fn(),
}));

vi.mock("./db", () => database);

import {
  ADMIN_SESSION_COOKIE,
  authenticateAdminRequest,
  createAdminLoginSession,
  revokeAdminLoginSession,
} from "./adminAuth";

const TEST_LOGIN_ID = "foqi-test-manager";
const TEST_PASSWORD = "unit-test-password-2026";
let requestSequence = 0;

type SessionRow = {
  tokenHash: string;
  credentialFingerprint: string;
  expiresAt: Date;
  createdAt: Date;
};

function request(cookie = ""): Request {
  requestSequence += 1;
  return {
    ip: `127.0.0.${requestSequence}`,
    headers: cookie ? { cookie } : {},
  } as unknown as Request;
}

function response() {
  const recorder = {
    cookie: vi.fn(),
    clearCookie: vi.fn(),
  };
  return { res: recorder as unknown as Response, recorder };
}

function issuedSession(recorder: ReturnType<typeof response>["recorder"]) {
  const token = recorder.cookie.mock.calls[0]?.[1] as string | undefined;
  if (!token) throw new Error("Expected a session cookie to be issued");
  const row = database.createAdminSession.mock.calls[0]?.[0] as SessionRow | undefined;
  if (!row) throw new Error("Expected a session row to be persisted");
  return { token, row };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("PRAYER_ADMIN_LOGIN_ID", TEST_LOGIN_ID);
  vi.stubEnv("PRAYER_ADMIN_PASSWORD", TEST_PASSWORD);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("admin authentication", () => {
  it("rejects incorrect credentials without creating a session", async () => {
    await expect(createAdminLoginSession(request(), response().res, "wrong-id", TEST_PASSWORD))
      .rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(database.createAdminSession).not.toHaveBeenCalled();
  });

  it("rejects a configured password that is shorter than twelve characters", async () => {
    vi.stubEnv("PRAYER_ADMIN_PASSWORD", "too-short");
    await expect(createAdminLoginSession(request(), response().res, TEST_LOGIN_ID, TEST_PASSWORD))
      .rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(database.createAdminSession).not.toHaveBeenCalled();
  });

  it("stores a token digest and issues an eight-hour secure Preview cookie", async () => {
    const res = response();
    const result = await createAdminLoginSession(request(), res.res, TEST_LOGIN_ID, TEST_PASSWORD);
    const { token, row } = issuedSession(res.recorder);
    const cookieOptions = res.recorder.cookie.mock.calls[0]?.[2];

    expect(result.success).toBe(true);
    expect(result.expiresAt.getTime() - row.createdAt.getTime()).toBe(8 * 60 * 60 * 1000);
    expect(token).toMatch(/^[A-Za-z0-9_-]{40,60}$/);
    expect(row.tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(row.tokenHash).not.toBe(token);
    expect(row.credentialFingerprint).not.toContain(TEST_PASSWORD);
    expect(cookieOptions).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/api",
      maxAge: 8 * 60 * 60 * 1000,
    });
  });

  it("authenticates a valid session and removes an expired session", async () => {
    const res = response();
    await createAdminLoginSession(request(), res.res, TEST_LOGIN_ID, TEST_PASSWORD);
    const { token, row } = issuedSession(res.recorder);
    database.getAdminSessionByTokenHash.mockResolvedValueOnce(row);

    const authenticated = await authenticateAdminRequest(request(`${ADMIN_SESSION_COOKIE}=${token}`));
    expect(authenticated).toEqual({ tokenHash: row.tokenHash, expiresAt: row.expiresAt });

    database.getAdminSessionByTokenHash.mockResolvedValueOnce({
      ...row,
      expiresAt: new Date(Date.now() - 1),
    });
    const expired = await authenticateAdminRequest(request(`${ADMIN_SESSION_COOKIE}=${token}`));
    expect(expired).toBeNull();
    expect(database.deleteAdminSession).toHaveBeenCalledWith(row.tokenHash);
  });

  it("revokes a session when the configured credentials change", async () => {
    const res = response();
    await createAdminLoginSession(request(), res.res, TEST_LOGIN_ID, TEST_PASSWORD);
    const { token, row } = issuedSession(res.recorder);
    database.getAdminSessionByTokenHash.mockResolvedValueOnce(row);
    vi.stubEnv("PRAYER_ADMIN_PASSWORD", "rotated-password-2026");

    const authenticated = await authenticateAdminRequest(request(`${ADMIN_SESSION_COOKIE}=${token}`));
    expect(authenticated).toBeNull();
    expect(database.deleteAdminSession).toHaveBeenCalledWith(row.tokenHash);
  });

  it("clears the cookie and revokes its stored digest on logout", async () => {
    const res = response();
    await createAdminLoginSession(request(), res.res, TEST_LOGIN_ID, TEST_PASSWORD);
    const { token, row } = issuedSession(res.recorder);

    await expect(revokeAdminLoginSession(request(`${ADMIN_SESSION_COOKIE}=${token}`), res.res))
      .resolves.toEqual({ success: true });

    expect(database.deleteAdminSession).toHaveBeenCalledWith(row.tokenHash);
    expect(res.recorder.clearCookie).toHaveBeenCalledWith(ADMIN_SESSION_COOKIE, expect.objectContaining({
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/api",
    }));
  });

  it("rate-limits further login attempts after eight failures", async () => {
    const req = request();
    for (let attempt = 0; attempt < 8; attempt += 1) {
      await expect(createAdminLoginSession(req, response().res, "wrong-id", TEST_PASSWORD))
        .rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }

    await expect(createAdminLoginSession(req, response().res, TEST_LOGIN_ID, TEST_PASSWORD))
      .rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    expect(database.createAdminSession).not.toHaveBeenCalled();
  });
});
