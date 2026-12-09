import { createHash } from "node:crypto";
import type { Request } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createLineIdentityVerifier,
  LineAuthenticationError,
} from "./lineIdentity";

const token = "synthetic-test-token-never-a-real-line-token";
const channelId = "2012620813";

function request(headers: Record<string, string | string[]>): Request {
  return { headers } as unknown as Request;
}

function verifiedResponse(overrides: Record<string, unknown> = {}) {
  return new Response(
    JSON.stringify({
      iss: "https://access.line.me",
      sub: "Usynthetic-subject",
      aud: channelId,
      exp: 2_000_000,
      ...overrides,
    }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
}

afterEach(() => vi.restoreAllMocks());

describe("LINE identity verification", () => {
  it("bounds distinct in-flight requests before making provider fetches", async () => {
    const resolvers: ((response: Response) => void)[] = [];
    const fetchImpl = vi.fn(
      () => new Promise<Response>(resolve => resolvers.push(resolve))
    );
    const verifier = createLineIdentityVerifier({
      fetchImpl,
      now: () => 1_000_000,
    });
    const requests = Array.from({ length: 32 }, (_, index) =>
      verifier.verifyToken(`synthetic-${index}`)
    );
    await expect(
      verifier.verifyToken("synthetic-over-limit")
    ).rejects.toBeInstanceOf(LineAuthenticationError);
    expect(fetchImpl).toHaveBeenCalledTimes(32);
    resolvers.forEach(resolve => resolve(verifiedResponse()));
    await Promise.all(requests);
  });

  it("uses the official form POST and derives owner identity only from channel plus sub", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(verifiedResponse());
    const verifier = createLineIdentityVerifier({
      fetchImpl,
      now: () => 1_000_000,
    });

    const ownerKey = await verifier.requireLineOwner(
      request({ "x-prayer-line-token": token })
    );

    expect(ownerKey).toBe(
      createHash("sha256")
        .update(`${channelId}:Usynthetic-subject`)
        .digest("hex")
    );
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.line.me/oauth2/v2.1/verify");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      "content-type": "application/x-www-form-urlencoded",
    });
    expect(String(init.body)).toContain(
      `id_token=${encodeURIComponent(token)}`
    );
    expect(String(init.body)).toContain(`client_id=${channelId}`);
  });

  it("coalesces concurrent verification and expires the digest cache at the earlier limit", async () => {
    let nowMs = 1_000_000;
    let resolveFetch: ((response: Response) => void) | undefined;
    const fetchImpl = vi.fn().mockImplementation(
      () =>
        new Promise<Response>(resolve => {
          resolveFetch = resolve;
        })
    );
    const verifier = createLineIdentityVerifier({
      fetchImpl,
      now: () => nowMs,
      maxCacheTtlMs: 5_000,
    });

    const first = verifier.verifyToken(token);
    const second = verifier.verifyToken(token);
    expect(fetchImpl).toHaveBeenCalledOnce();
    resolveFetch?.(verifiedResponse());
    await expect(Promise.all([first, second])).resolves.toHaveLength(2);
    expect(verifier.cacheSize()).toBe(1);

    await verifier.verifyToken(token);
    expect(fetchImpl).toHaveBeenCalledOnce();
    nowMs += 5_001;
    fetchImpl.mockResolvedValueOnce(verifiedResponse());
    await verifier.verifyToken(token);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it.each([
    [{ "x-prayer-line-token": "" }, "missing token"],
    [{ "x-prayer-line-token": "x".repeat(4097) }, "oversized token"],
    [{ "x-prayer-line-token": [token, token] }, "duplicate header"],
  ])("rejects %s before provider verification", async (headers, _label) => {
    const fetchImpl = vi.fn();
    const verifier = createLineIdentityVerifier({ fetchImpl });
    await expect(
      verifier.requireLineOwner(request(headers))
    ).rejects.toBeInstanceOf(LineAuthenticationError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    ["https://example.invalid", channelId, "Usubject", 2_000_000],
    ["https://access.line.me", "wrong-channel", "Usubject", 2_000_000],
    ["https://access.line.me", channelId, "", 2_000_000],
    ["https://access.line.me", channelId, "Usubject", 1_000],
  ])(
    "rejects issuer/audience/subject/expired responses",
    async (iss, aud, sub, exp) => {
      const fetchImpl = vi
        .fn()
        .mockResolvedValue(verifiedResponse({ iss, aud, sub, exp }));
      const verifier = createLineIdentityVerifier({
        fetchImpl,
        now: () => 1_000_000,
      });
      await expect(verifier.verifyToken(token)).rejects.toBeInstanceOf(
        LineAuthenticationError
      );
    }
  );
});
