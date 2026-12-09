import express from "express";
import type { Server } from "node:http";
import { initTRPC } from "@trpc/server";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { privateCardResponseMeta } from "./_core/privateCardResponseMeta";

let server: Server;
let base: string;

beforeAll(async () => {
  const t = initTRPC.create();
  const router = t.router({
    myCards: t.router({
      fixture: t.procedure.query(() => ({ fixture: true })),
    }),
    publicFixture: t.procedure.query(() => ({ public: true })),
  });
  const app = express();
  app.use(
    "/trpc",
    createExpressMiddleware({ router, responseMeta: privateCardResponseMeta })
  );
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Missing test listener");
  base = `http://127.0.0.1:${address.port}/trpc`;
});

afterAll(async () => {
  if (server)
    await new Promise<void>((resolve, reject) =>
      server.close(error => (error ? reject(error) : resolve()))
    );
});

describe("private card real HTTP response metadata", () => {
  it("preserves owner-header Vary after tRPC defaults are generated", async () => {
    const response = await fetch(`${base}/myCards.fixture`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("vary")).toContain("x-prayer-line-token");
    expect(response.headers.get("vary")).toContain("trpc-accept");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("makes the whole mixed batch private", async () => {
    const response = await fetch(
      `${base}/myCards.fixture,publicFixture?batch=1`
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("vary")).toContain("x-prayer-line-token");
  });

  it("does not alter unrelated public queries", async () => {
    const response = await fetch(`${base}/publicFixture`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control") ?? "").not.toContain(
      "private"
    );
    expect(response.headers.get("vary") ?? "").not.toContain(
      "x-prayer-line-token"
    );
  });
});
