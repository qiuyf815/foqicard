import { beforeEach, describe, expect, it, vi } from "vitest";
import superjson from "superjson";
import {
  createCardAccountService,
  createCardUploadInput,
  LineCardAccountError,
  LineCardRevocationError,
  type CardAccountSdk,
} from "../client/src/features/line/cardAccount";
import { LINE_ID_TOKEN_HEADER, PRAYER_SITE_ORIGIN } from "../shared/line";

const token = "PRIVATE-ID-TOKEN-ONLY-IN-HEADER";
const cardData = {
  applicationNo: "FC-20261116-CLIENT",
  applicationDate: "2026-11-16",
  applicationLunarDate: "農曆十月初八",
  applicationLunarMonth: "十",
  cardId: "birthday" as const,
  cardTitle: "生日祈福卡（壽星卡）",
  recipientName: "測試稱呼",
  birthdayTemplateId: "HB01-01",
};
const upload = { cardData, pngBase64: "cG5nLWJ5dGVz", consent: true as const };
const ticket = {
  shareId: "11111111-1111-4111-8111-111111111111",
  originalUrl: `${PRAYER_SITE_ORIGIN}/api/card-shares/capability/original.png`,
  previewUrl: `${PRAYER_SITE_ORIGIN}/api/card-shares/capability/preview.jpg`,
  expiresAt: "2026-11-17T00:00:00.000Z",
};
const ok = (value: unknown) =>
  new Response(
    JSON.stringify({ result: { data: superjson.serialize(value) } }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );

function setup() {
  const sdk: CardAccountSdk = {
    isLoggedIn: vi.fn(() => true),
    getIDToken: vi.fn(() => token),
    isInClient: vi.fn(() => true),
    isApiAvailable: vi.fn(() => true),
    shareTargetPicker: vi.fn(async () => ({ status: "success" })),
  };
  const fetcher = vi.fn(async (url: string | URL | Request) => {
    if (String(url).includes("createShare")) return ok(ticket);
    if (String(url).includes("revokeShare")) return ok({ revoked: true });
    return ok({
      id: ticket.shareId,
      alreadyCollected: false,
      expiresAt: ticket.expiresAt,
    });
  });
  const service = createCardAccountService({
    getSdk: async () => sdk,
    fetch: fetcher as typeof fetch,
  });
  return { sdk, fetcher, service };
}

beforeEach(() => vi.restoreAllMocks());

describe("LINE card client privacy and saved PNG transport", () => {
  it("puts raw identity token only in header, never URL or JSON", async () => {
    const { service, fetcher } = setup();
    await service.collect(upload);
    const [url, init] = fetcher.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("/api/trpc/myCards.collect");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ [LINE_ID_TOKEN_HEADER]: token });
    expect(url).not.toContain(token);
    expect(init.body).not.toContain(token);
    expect(superjson.deserialize(JSON.parse(String(init.body)))).toEqual(
      upload
    );
  });
  it("lists metadata by GET with authentication, no token query", async () => {
    const { service, fetcher } = setup();
    await service.list(2);
    const [url, init] = fetcher.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const parsed = new URL(url, PRAYER_SITE_ORIGIN);
    expect(
      superjson.deserialize(JSON.parse(parsed.searchParams.get("input")!))
    ).toEqual({ page: 2 });
    expect(init.method).toBe("GET");
    expect(url).not.toContain(token);
  });
  it("requires LINE login instead of a client-supplied identity", async () => {
    const { service, sdk, fetcher } = setup();
    vi.mocked(sdk.isLoggedIn).mockReturnValue(false);
    await expect(service.collect(upload)).rejects.toMatchObject({
      code: "AUTH",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("requires an actual ID token rather than empty SDK identity", async () => {
    const { service, sdk, fetcher } = setup();
    vi.mocked(sdk.getIDToken).mockReturnValue(null);
    await expect(service.list()).rejects.toMatchObject({ code: "AUTH" });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("does not expose backend raw authentication errors", async () => {
    const { service, fetcher } = setup();
    fetcher.mockResolvedValue(new Response(token, { status: 401 }));
    await expect(service.list()).rejects.toMatchObject({ code: "AUTH" });
    try {
      await service.list();
    } catch (error) {
      expect((error as Error).message).not.toContain(token);
    }
  });
  it("requires protected PNG content type for stored full images", async () => {
    const { service, fetcher } = setup();
    fetcher.mockResolvedValue(
      new Response("not an image", { headers: { "content-type": "text/html" } })
    );
    await expect(service.fetchImage(ticket.shareId)).rejects.toBeInstanceOf(
      LineCardAccountError
    );
  });
  it("fetches an owned private image through header and creates no public asset", async () => {
    const { service, fetcher } = setup();
    fetcher.mockResolvedValue(
      new Response("png", { headers: { "content-type": "image/png" } })
    );
    const blob = await service.fetchImage(ticket.shareId);
    expect(blob.type).toBe("image/png");
    const [url, init] = fetcher.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(`/api/my-cards/${ticket.shareId}/image`);
    expect(init.headers).toMatchObject({ [LINE_ID_TOKEN_HEADER]: token });
  });
  it("retains metadata selection/month and strips unnecessary private properties", async () => {
    const source = new Blob(["exact PNG bytes"], { type: "image/png" });
    const value = await createCardUploadInput(
      {
        ...cardData,
        applicantName: "not needed",
        idToken: token,
        practiceTexts: ["not needed"],
      },
      source
    );
    expect(value.cardData).toEqual(cardData);
    expect(atob(value.pngBase64)).toBe("exact PNG bytes");
    expect(value).not.toHaveProperty("idToken");
    expect(value.cardData).not.toHaveProperty("applicantName");
  });
});

describe("complete image friend sharing", () => {
  it("exposes failed revocation with retry ID instead of silently claiming cleanup", async () => {
    const { service, sdk, fetcher } = setup();
    vi.mocked(sdk.shareTargetPicker).mockResolvedValue(undefined);
    fetcher.mockImplementation(async url =>
      String(url).includes("createShare")
        ? ok(ticket)
        : new Response("temporary failure", { status: 503 })
    );
    await expect(
      service.share({ source: "upload", ...upload })
    ).rejects.toMatchObject({
      shareId: ticket.shareId,
      name: "LineCardRevocationError",
    });
    fetcher.mockImplementation(async () => ok({ revoked: true }));
    await expect(service.revoke(ticket.shareId)).resolves.toEqual({
      revoked: true,
    });
  });

  it("does not claim a failed cleanup on picker failure was revoked", async () => {
    const { service, sdk, fetcher } = setup();
    vi.mocked(sdk.shareTargetPicker).mockRejectedValue(
      new Error("native picker failed")
    );
    fetcher.mockImplementation(async url =>
      String(url).includes("createShare")
        ? ok(ticket)
        : new Response("unauthorized", { status: 401 })
    );
    await expect(
      service.share({ source: "upload", ...upload })
    ).rejects.toBeInstanceOf(LineCardRevocationError);
  });

  it("sends actual HTTPS image message, not an application link or blob URL", async () => {
    const { service, sdk, fetcher } = setup();
    expect(await service.share({ source: "upload", ...upload })).toEqual({
      status: "success",
    });
    expect(sdk.shareTargetPicker).toHaveBeenCalledWith(
      [
        {
          type: "image",
          originalContentUrl: ticket.originalUrl,
          previewImageUrl: ticket.previewUrl,
        },
      ],
      { isMultiple: true }
    );
    expect(fetcher.mock.calls.map(([url]) => String(url))).not.toEqual(
      expect.arrayContaining([expect.stringContaining("revokeShare")])
    );
  });
  it("shares an existing private collection using only its ID, not a new upload", async () => {
    const { service, fetcher } = setup();
    await service.share({
      source: "collection",
      id: ticket.shareId,
      consent: true,
    });
    const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(superjson.deserialize(JSON.parse(String(init.body)))).toEqual({
      source: "collection",
      id: ticket.shareId,
      consent: true,
    });
  });
  it("checks picker availability before uploading personal PNG", async () => {
    const { service, sdk, fetcher } = setup();
    vi.mocked(sdk.isApiAvailable).mockReturnValue(false);
    await expect(
      service.share({ source: "upload", ...upload })
    ).rejects.toMatchObject({ code: "UNAVAILABLE" });
    expect(fetcher).not.toHaveBeenCalled();
    expect(sdk.shareTargetPicker).not.toHaveBeenCalled();
  });
  it("does not invoke native sharing from a normal external browser", async () => {
    const { service, sdk, fetcher } = setup();
    vi.mocked(sdk.isInClient).mockReturnValue(false);
    await expect(
      service.share({ source: "upload", ...upload })
    ).rejects.toMatchObject({ code: "UNAVAILABLE" });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("reports cancellation, revokes its capability, does not claim success", async () => {
    const { service, sdk, fetcher } = setup();
    vi.mocked(sdk.shareTargetPicker).mockResolvedValue(undefined);
    expect(await service.share({ source: "upload", ...upload })).toEqual({
      status: "cancelled",
    });
    expect(
      fetcher.mock.calls.some(([url]) => String(url).includes("revokeShare"))
    ).toBe(true);
  });
  it("revokes temporary capability when picker fails", async () => {
    const { service, sdk, fetcher } = setup();
    vi.mocked(sdk.shareTargetPicker).mockRejectedValue(
      new Error("native failure")
    );
    await expect(
      service.share({ source: "upload", ...upload })
    ).rejects.toMatchObject({ code: "UNAVAILABLE" });
    expect(
      fetcher.mock.calls.some(([url]) => String(url).includes("revokeShare"))
    ).toBe(true);
  });
  it("does not open picker after the originating view is gone", async () => {
    const { service, sdk, fetcher } = setup();
    const active = vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false);
    expect(
      await service.share({ source: "upload", ...upload }, active)
    ).toEqual({ status: "cancelled" });
    expect(sdk.shareTargetPicker).not.toHaveBeenCalled();
    expect(
      fetcher.mock.calls.some(([url]) => String(url).includes("revokeShare"))
    ).toBe(true);
  });
  it("never sends a malicious foreign image URL through LINE", async () => {
    const { service, sdk, fetcher } = setup();
    fetcher.mockImplementation(async url =>
      ok(
        String(url).includes("createShare")
          ? { ...ticket, originalUrl: "https://foreign.example/image.png" }
          : { revoked: true }
      )
    );
    await expect(
      service.share({ source: "upload", ...upload })
    ).rejects.toMatchObject({ code: "UNAVAILABLE" });
    expect(sdk.shareTargetPicker).not.toHaveBeenCalled();
  });
});
