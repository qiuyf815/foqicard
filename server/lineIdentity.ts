import { createHash } from "node:crypto";
import type { Request } from "express";
import { LINE_CHANNEL_ID, LINE_ID_TOKEN_HEADER } from "../shared/line";

const LINE_VERIFY_URL = "https://api.line.me/oauth2/v2.1/verify";
const MAX_HEADER_LENGTH = 4096;
const MAX_CACHE_ENTRIES = 1000;
const MAX_CACHE_TTL_MS = 5 * 60 * 1000;
const VERIFY_TIMEOUT_MS = 5000;
const MAX_IN_FLIGHT = 32;

export class LineAuthenticationError extends Error {
  constructor() {
    super("LINE authentication failed");
    this.name = "LineAuthenticationError";
  }
}

export type VerifiedLineIdentity = {
  ownerKey: string;
  expiresAt: Date;
};

type LineVerifyResponse = {
  iss?: unknown;
  sub?: unknown;
  aud?: unknown;
  exp?: unknown;
};

type CacheEntry = VerifiedLineIdentity & {
  cacheExpiresAt: number;
};

export type LineIdentityVerifierOptions = {
  fetchImpl?: typeof fetch;
  now?: () => number;
  channelId?: string;
  maxCacheEntries?: number;
  maxCacheTtlMs?: number;
};

export type LineIdentityVerifier = {
  verifyToken(token: string): Promise<VerifiedLineIdentity>;
  requireLineOwner(req: Request): Promise<string>;
  clearCache(): void;
  cacheSize(): number;
};

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function asValidSub(value: unknown): string | null {
  if (typeof value !== "string" || value.length < 1 || value.length > 255)
    return null;
  if (!/^[\x21-\x7e]+$/.test(value)) return null;
  return value;
}

function readLineToken(req: Request): string {
  const header = req.headers[LINE_ID_TOKEN_HEADER];
  if (Array.isArray(header) || typeof header !== "string")
    throw new LineAuthenticationError();
  const token = header.trim();
  if (!token || token.length > MAX_HEADER_LENGTH || token !== header) {
    throw new LineAuthenticationError();
  }
  return token;
}

function parseVerifyResponse(value: unknown): LineVerifyResponse {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new LineAuthenticationError();
  }
  return value as LineVerifyResponse;
}

function getExpiryMilliseconds(exp: unknown, nowMs: number): number {
  if (typeof exp !== "number" || !Number.isSafeInteger(exp))
    throw new LineAuthenticationError();
  const expiresAt = exp * 1000;
  if (!Number.isFinite(expiresAt) || expiresAt <= nowMs)
    throw new LineAuthenticationError();
  return expiresAt;
}

export function createLineIdentityVerifier(
  options: LineIdentityVerifierOptions = {}
): LineIdentityVerifier {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => Date.now());
  const channelId = options.channelId ?? LINE_CHANNEL_ID;
  const maxCacheEntries = Math.max(
    1,
    Math.min(options.maxCacheEntries ?? MAX_CACHE_ENTRIES, MAX_CACHE_ENTRIES)
  );
  const maxCacheTtlMs = Math.max(
    1,
    Math.min(options.maxCacheTtlMs ?? MAX_CACHE_TTL_MS, MAX_CACHE_TTL_MS)
  );
  const cache = new Map<string, CacheEntry>();
  const inFlight = new Map<string, Promise<VerifiedLineIdentity>>();

  function pruneCache(nowMs: number) {
    for (const [digest, entry] of cache) {
      if (entry.cacheExpiresAt <= nowMs) cache.delete(digest);
    }
    while (cache.size > maxCacheEntries) {
      const oldest = cache.keys().next().value as string | undefined;
      if (!oldest) break;
      cache.delete(oldest);
    }
  }

  async function verifyToken(token: string): Promise<VerifiedLineIdentity> {
    const tokenDigest = sha256(token);
    const nowMs = now();
    pruneCache(nowMs);
    const cached = cache.get(tokenDigest);
    if (
      cached &&
      cached.cacheExpiresAt > nowMs &&
      cached.expiresAt.getTime() > nowMs
    ) {
      // Refresh insertion order while retaining a bounded, deterministic LRU-ish cache.
      cache.delete(tokenDigest);
      cache.set(tokenDigest, cached);
      return {
        ownerKey: cached.ownerKey,
        expiresAt: new Date(cached.expiresAt),
      };
    }

    const existing = inFlight.get(tokenDigest);
    if (existing) return existing;
    if (inFlight.size >= MAX_IN_FLIGHT) throw new LineAuthenticationError();

    const verification = (async () => {
      try {
        const body = new URLSearchParams({
          id_token: token,
          client_id: channelId,
        });
        const response = await fetchImpl(LINE_VERIFY_URL, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body,
          signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
        });
        if (!response.ok) throw new LineAuthenticationError();
        const data = parseVerifyResponse(await response.json());
        const currentMs = now();
        const expiresAtMs = getExpiryMilliseconds(data.exp, currentMs);
        if (data.iss !== "https://access.line.me" || data.aud !== channelId) {
          throw new LineAuthenticationError();
        }
        const sub = asValidSub(data.sub);
        if (!sub) throw new LineAuthenticationError();

        const identity: VerifiedLineIdentity = {
          ownerKey: sha256(`${channelId}:${sub}`),
          expiresAt: new Date(expiresAtMs),
        };
        const cacheExpiresAt = Math.min(expiresAtMs, currentMs + maxCacheTtlMs);
        cache.set(tokenDigest, { ...identity, cacheExpiresAt });
        pruneCache(currentMs);
        return identity;
      } catch (error) {
        if (error instanceof LineAuthenticationError) throw error;
        // Do not leak provider details or token material to callers.
        throw new LineAuthenticationError();
      }
    })();

    inFlight.set(tokenDigest, verification);
    try {
      return await verification;
    } finally {
      inFlight.delete(tokenDigest);
    }
  }

  async function requireLineOwner(req: Request): Promise<string> {
    const token = readLineToken(req);
    const identity = await verifyToken(token);
    return identity.ownerKey;
  }

  return {
    verifyToken,
    requireLineOwner,
    clearCache() {
      cache.clear();
      inFlight.clear();
    },
    cacheSize() {
      pruneCache(now());
      return cache.size;
    },
  };
}

const defaultLineIdentityVerifier = createLineIdentityVerifier();

export async function requireLineOwner(req: Request): Promise<string> {
  return defaultLineIdentityVerifier.requireLineOwner(req);
}

/** Test-only reset hook that does not expose token or cache contents. */
export function clearLineIdentityCache(): void {
  defaultLineIdentityVerifier.clearCache();
}
