import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { TRPCError } from "@trpc/server";
import { createAdminSession, deleteAdminSession, deleteExpiredAdminSessions, getAdminSessionByTokenHash } from "./db";
import { getSessionCookieOptions } from "./_core/cookies";

export const ADMIN_SESSION_COOKIE = "foqi_admin_session_v1";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_LOGINS = 8;
const failedLogins = new Map<string, { count: number; resetAt: number }>();

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function safeStringEqual(left: string, right: string) {
  const leftDigest = createHash("sha256").update(left).digest();
  const rightDigest = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

function credentialFingerprint(token: string, loginId: string, password: string) {
  return createHmac("sha256", token).update(`${loginId}\u0000${password}`).digest("hex");
}

function configuredCredentials() {
  return {
    loginId: process.env.PRAYER_ADMIN_LOGIN_ID?.trim() ?? "",
    password: process.env.PRAYER_ADMIN_PASSWORD ?? "",
  };
}

function requestKey(req: Request) {
  return req.ip || "unknown";
}

function ensureAttemptAllowed(req: Request) {
  const key = requestKey(req);
  const now = Date.now();
  const bucket = failedLogins.get(key);
  if (bucket && bucket.resetAt > now && bucket.count >= MAX_FAILED_LOGINS) {
    throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "登入嘗試次數過多，請稍後再試。" });
  }
  if (!bucket || bucket.resetAt <= now) failedLogins.set(key, { count: 0, resetAt: now + LOGIN_WINDOW_MS });
  if (failedLogins.size > 1000) {
    for (const [ip, state] of failedLogins) {
      if (state.resetAt <= now) failedLogins.delete(ip);
    }
  }
}

function recordFailedAttempt(req: Request) {
  const key = requestKey(req);
  const now = Date.now();
  const bucket = failedLogins.get(key);
  if (!bucket || bucket.resetAt <= now) failedLogins.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  else bucket.count += 1;
}

function clearFailedAttempts(req: Request) {
  failedLogins.delete(requestKey(req));
}

function readCookie(req: Request, name: string) {
  const cookies = req.headers.cookie?.split(";") ?? [];
  for (const part of cookies) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    const value = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return "";
    }
  }
  return "";
}

function getCookieToken(req: Request) {
  const token = readCookie(req, ADMIN_SESSION_COOKIE);
  return /^[A-Za-z0-9_-]{40,60}$/.test(token) ? token : "";
}

function cookieOptions(req: Request) {
  return { ...getSessionCookieOptions(req), path: "/api" };
}

export async function createAdminLoginSession(
  req: Request,
  res: Response,
  submittedId: string,
  submittedPassword: string,
) {
  ensureAttemptAllowed(req);
  const credentials = configuredCredentials();
  if (!credentials.loginId || credentials.password.length < 12) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "管理員尚未完成安全設定，請聯絡系統管理者。",
    });
  }

  const validId = safeStringEqual(submittedId.trim(), credentials.loginId);
  const validPassword = safeStringEqual(submittedPassword, credentials.password);
  if (!validId || !validPassword) {
    recordFailedAttempt(req);
    throw new TRPCError({ code: "UNAUTHORIZED", message: "登入 ID 或密碼不正確。" });
  }

  clearFailedAttempts(req);
  await deleteExpiredAdminSessions();
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  const fingerprint = credentialFingerprint(token, credentials.loginId, credentials.password);
  await createAdminSession({ tokenHash: sha256(token), credentialFingerprint: fingerprint, expiresAt, createdAt: now });
  res.cookie(ADMIN_SESSION_COOKIE, token, { ...cookieOptions(req), maxAge: SESSION_TTL_MS });
  return { success: true as const, expiresAt };
}

export async function authenticateAdminRequest(req: Request) {
  const token = getCookieToken(req);
  if (!token) return null;
  const tokenHash = sha256(token);
  const session = await getAdminSessionByTokenHash(tokenHash);
  if (!session) return null;
  const credentials = configuredCredentials();
  if (!credentials.loginId || credentials.password.length < 12 || session.expiresAt.getTime() <= Date.now()) {
    await deleteAdminSession(tokenHash);
    return null;
  }
  const currentFingerprint = credentialFingerprint(token, credentials.loginId, credentials.password);
  if (!safeStringEqual(session.credentialFingerprint, currentFingerprint)) {
    await deleteAdminSession(tokenHash);
    return null;
  }
  return { tokenHash, expiresAt: session.expiresAt };
}

export async function revokeAdminLoginSession(req: Request, res: Response) {
  const token = getCookieToken(req);
  if (token) await deleteAdminSession(sha256(token));
  res.clearCookie(ADMIN_SESSION_COOKIE, cookieOptions(req));
  return { success: true as const };
}

export async function verifyAdminExportRequest(req: Request) {
  return authenticateAdminRequest(req);
}
