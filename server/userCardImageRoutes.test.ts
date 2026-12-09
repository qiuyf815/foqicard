import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  owner: vi.fn(),
  privateImage: vi.fn(),
  publicImage: vi.fn(),
}));
vi.mock("./lineIdentity", () => ({ requireLineOwner: mocks.owner }));
vi.mock("./userCardsDb", () => ({
  getPrivateCardImage: mocks.privateImage,
  getPublicCardImage: mocks.publicImage,
}));
import { registerUserCardImageRoutes } from "./userCardImages";
const id = "11111111-1111-4111-8111-111111111111";
const bytes = Buffer.from("synthetic binary PNG");
function routes() {
  const handlers = new Map<string, Function>();
  registerUserCardImageRoutes({
    get: (path: string, handler: Function) => handlers.set(path, handler),
  } as any);
  return handlers;
}
function response() {
  const res = {
    code: 0,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    status(code: number) {
      this.code = code;
      return this;
    },
    set(headers: Record<string, string>) {
      Object.assign(this.headers, headers);
      return this;
    },
    send(body: unknown) {
      this.body = body;
      return this;
    },
  };
  return res;
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.owner.mockResolvedValue("verified-owner");
  mocks.privateImage.mockResolvedValue(bytes);
  mocks.publicImage.mockResolvedValue(bytes);
});
describe("private PNG and capability HTTP endpoints", () => {
  it("rejects an anonymous direct image URL before DB read", async () => {
    mocks.owner.mockRejectedValue(new Error("not authenticated"));
    const res = response();
    await routes().get("/api/my-cards/:id/image")!(
      { params: { id }, headers: {} },
      res
    );
    expect(res.code).toBe(401);
    expect(mocks.privateImage).not.toHaveBeenCalled();
    expect(res.headers["Cache-Control"]).toBe("no-store");
  });
  it.each(["image", "preview"])(
    "scopes private %s image to verified owner",
    async kind => {
      const res = response();
      await routes().get(`/api/my-cards/:id/${kind}`)!(
        { params: { id }, headers: {} },
        res
      );
      expect(res.code).toBe(200);
      expect(res.body).toEqual(bytes);
      expect(mocks.privateImage).toHaveBeenCalledWith(
        "verified-owner",
        id,
        kind === "image" ? "original" : "preview"
      );
      expect(res.headers).toMatchObject({
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Content-Type": kind === "image" ? "image/png" : "image/jpeg",
      });
    }
  );
  it("does not serve an invalid or foreign resource ID", async () => {
    const res = response();
    await routes().get("/api/my-cards/:id/image")!(
      { params: { id: "unknown" }, headers: {} },
      res
    );
    expect(res.code).toBe(404);
    expect(mocks.privateImage).not.toHaveBeenCalled();
  });
  it.each(["original.png", "preview.jpg"])(
    "serves %s only through a live capability",
    async kind => {
      const res = response();
      await routes().get(`/api/card-shares/:token/${kind}`)!(
        { params: { token: "opaque-capability" } },
        res
      );
      expect(res.code).toBe(200);
      expect(res.body).toEqual(bytes);
      expect(mocks.owner).not.toHaveBeenCalled();
      expect(mocks.publicImage).toHaveBeenCalledWith(
        "opaque-capability",
        kind === "original.png" ? "original" : "preview"
      );
      expect(res.headers).toMatchObject({
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
      });
    }
  );
  it("returns 404 rather than an SPA page after capability revoke or expiry", async () => {
    mocks.publicImage.mockResolvedValue(undefined);
    const res = response();
    await routes().get("/api/card-shares/:token/original.png")!(
      { params: { token: "expired-capability" } },
      res
    );
    expect(res.code).toBe(404);
    expect(res.body).toBe("Not found");
  });
});
