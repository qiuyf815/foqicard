import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  requireOwner: vi.fn(),
  list: vi.fn(),
  collect: vi.fn(),
  remove: vi.fn(),
  createCollection: vi.fn(),
  createTemporary: vi.fn(),
  revoke: vi.fn(),
  normalize: vi.fn(),
  decode: vi.fn(),
  validate: vi.fn(),
}));
vi.mock("./lineIdentity", () => ({ requireLineOwner: mocks.requireOwner }));
vi.mock("./userCardsDb", () => ({
  CardContentConflictError: class extends Error {},
  CardInputError: class extends Error {},
  CardNotFoundError: class extends Error {},
  listCollectedCards: mocks.list,
  collectUserCard: mocks.collect,
  removeCollectedCard: mocks.remove,
  createCollectionShare: mocks.createCollection,
  createTemporaryShare: mocks.createTemporary,
  revokeShare: mocks.revoke,
  normalizeCollectionCardData: mocks.normalize,
}));
vi.mock("./userCardImages", () => ({
  InvalidCardImageError: class extends Error {},
  decodePngBase64: mocks.decode,
  validateAndBuildCardImage: mocks.validate,
}));
import { myCardsRouter } from "./routers/myCards";

const id = "11111111-1111-4111-8111-111111111111";
const cardData = {
  applicationNo: "FC-20261116-API",
  applicationDate: "2026-11-16",
  applicationLunarDate: "農曆十月初八",
  applicationLunarMonth: "十",
  cardId: "birthday" as const,
  cardTitle: "生日祈福卡（壽星卡）",
  recipientName: "測試称呼",
  birthdayTemplateId: "HB01-01",
};
const upload = { cardData, pngBase64: "cG5nLWJ5dGVz", consent: true as const };
const asset = {
  originalPng: Buffer.from("synthetic PNG"),
  previewJpeg: Buffer.from("synthetic JPEG"),
  originalSha256: "synthetic-hash",
};
function caller() {
  const setHeader = vi.fn();
  const api = myCardsRouter.createCaller({
    req: { headers: {} },
    res: { setHeader },
    user: { role: "admin", openId: "not-line-owner" },
  } as any);
  return { api, setHeader };
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireOwner.mockResolvedValue("verified-line-owner");
  mocks.normalize.mockImplementation(data => data);
  mocks.decode.mockReturnValue(Buffer.from("synthetic PNG"));
  mocks.validate.mockResolvedValue(asset);
  mocks.list.mockResolvedValue({ items: [], page: 1, pageSize: 12, total: 0 });
  mocks.collect.mockResolvedValue({
    id,
    alreadyCollected: false,
    expiresAt: "2027-02-16T00:00:00Z",
  });
  mocks.createCollection.mockResolvedValue({
    shareId: id,
    token: "capability",
    expiresAt: new Date("2026-11-17T00:00:00Z"),
  });
  mocks.createTemporary.mockResolvedValue({
    shareId: id,
    token: "capability",
    expiresAt: new Date("2026-11-17T00:00:00Z"),
  });
});
describe("LINE-specific collection router", () => {
  it("gates even Manus admin using official LINE owner verification", async () => {
    mocks.requireOwner.mockRejectedValue(new Error("no LINE identity"));
    const { api } = caller();
    await expect(api.list({ page: 1 })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(api.collect(upload)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(api.remove({ id, confirm: true })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(
      api.createShare({ source: "collection", id, consent: true })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(api.revokeShare({ shareId: id })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    expect(mocks.list).not.toHaveBeenCalled();
    expect(mocks.collect).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(mocks.createCollection).not.toHaveBeenCalled();
    expect(mocks.revoke).not.toHaveBeenCalled();
  });
  it("uses verified owner and sends private/no-store metadata headers", async () => {
    const { api, setHeader } = caller();
    await api.list({ page: 1 });
    expect(mocks.list).toHaveBeenCalledWith("verified-line-owner", 1);
    expect(setHeader).toHaveBeenCalledWith(
      "Cache-Control",
      "private, no-store"
    );
    expect(setHeader).toHaveBeenCalledWith("Vary", "x-prayer-line-token");
  });
  it("does not accept self-reported owner or extra applicant fields", async () => {
    const { api } = caller();
    await api.collect({
      ...upload,
      ownerKey: "spoofed",
      cardData: { ...cardData, ownerKey: "spoofed", applicantName: "unused" },
    } as any);
    expect(mocks.collect).toHaveBeenCalledWith(
      "verified-line-owner",
      cardData,
      asset
    );
  });
  it("requires explicit collection and sharing consent", async () => {
    const { api } = caller();
    await expect(
      api.collect({ ...upload, consent: false } as any)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      api.createShare({ source: "collection", id, consent: false } as any)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.collect).not.toHaveBeenCalled();
    expect(mocks.createCollection).not.toHaveBeenCalled();
  });
  it("does not reupload or re-render an already collected source", async () => {
    const { api } = caller();
    const result = await api.createShare({
      source: "collection",
      id,
      consent: true,
    });
    expect(mocks.createCollection).toHaveBeenCalledWith(
      "verified-line-owner",
      id
    );
    expect(mocks.validate).not.toHaveBeenCalled();
    expect(mocks.createTemporary).not.toHaveBeenCalled();
    expect(result.originalUrl).toMatch(
      /^https:\/\/foqicard-xjkqkclb\.manus\.space\/api\/card-shares\//
    );
  });
  it("temporary uncollected sharing never silently calls collect", async () => {
    const { api } = caller();
    await api.createShare({ source: "upload", ...upload });
    expect(mocks.createTemporary).toHaveBeenCalledWith(
      "verified-line-owner",
      cardData,
      asset
    );
    expect(mocks.collect).not.toHaveBeenCalled();
  });
});
