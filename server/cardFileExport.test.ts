import { afterEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  createPrayerCardPdf,
  deliverCardFile,
  isLineWebView,
} from "../client/src/features/portal/cardFileExport";

const TWO_BY_ONE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADklEQVR4nGP4z8DwHwQBEPgD/U6VwW8AAAAASUVORK5CYII=";
const A5_WIDTH_POINTS = (210 / 25.4) * 72;
const A5_HEIGHT_POINTS = (148 / 25.4) * 72;

const makePng = () =>
  new Blob([Buffer.from(TWO_BY_ONE_PNG_BASE64, "base64")], {
    type: "image/png",
  });

class MockFile extends Blob {
  readonly name: string;
  readonly lastModified: number;

  constructor(parts: BlobPart[], name: string, options?: FilePropertyBag) {
    super(parts, options);
    this.name = name;
    this.lastModified = Date.now();
  }
}

type MockAnchor = {
  href: string;
  download: string;
  click: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
};

function installNavigator(
  userAgent: string,
  canShare?: ReturnType<typeof vi.fn>,
  share?: ReturnType<typeof vi.fn>
) {
  vi.stubGlobal("File", MockFile);
  vi.stubGlobal("navigator", { userAgent, canShare, share });
}

function installDesktopDocument() {
  const anchor: MockAnchor = {
    href: "",
    download: "",
    click: vi.fn(),
    remove: vi.fn(),
  };
  const appendChild = vi.fn();
  const documentMock = {
    body: { appendChild },
    createElement: vi.fn(() => anchor),
  };
  vi.stubGlobal("document", documentMock);
  return { anchor, appendChild, documentMock };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("createPrayerCardPdf", () => {
  it("embeds a real PNG on one A5 landscape page without adding PDF text", async () => {
    const result = await createPrayerCardPdf(makePng());

    expect(result.type).toBe("application/pdf");
    const pdf = await PDFDocument.load(await result.arrayBuffer());
    expect(pdf.getPageCount()).toBe(1);
    const page = pdf.getPage(0);
    expect(page.getWidth()).toBeCloseTo(A5_WIDTH_POINTS, 5);
    expect(page.getHeight()).toBeCloseTo(A5_HEIGHT_POINTS, 5);
    expect(page.getWidth() / page.getHeight()).toBeCloseTo(210 / 148, 5);
  });

  it("rejects invalid PNG bytes", async () => {
    const invalidPng = new Blob(["not a PNG"], { type: "image/png" });

    await expect(createPrayerCardPdf(invalidPng)).rejects.toThrow("PNG");
  });
});

describe("isLineWebView", () => {
  it("recognizes LINE user agents without treating ordinary mobile browsers as LINE", () => {
    expect(isLineWebView("Mozilla/5.0 Line/14.20.0")).toBe(true);
    expect(
      isLineWebView(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari"
      )
    ).toBe(false);
  });
});

describe("deliverCardFile", () => {
  it("shares a File directly on a mobile browser before any Blob read or URL creation", async () => {
    const canShare = vi.fn(() => true);
    const share = vi.fn().mockResolvedValue(undefined);
    installNavigator(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
      canShare,
      share
    );
    const blob = makePng();
    const arrayBuffer = vi.spyOn(blob, "arrayBuffer");
    const createObjectURL = vi.fn();
    const fetchMock = vi.fn();
    vi.stubGlobal("URL", { createObjectURL });
    vi.stubGlobal("fetch", fetchMock);

    const pending = deliverCardFile({
      blob,
      url: "blob:caller-owned",
      filename: "祈福卡.png",
    });

    expect(share).toHaveBeenCalledTimes(1);
    expect(share.mock.calls[0][0]).toEqual({ files: [expect.any(MockFile)] });
    const file = share.mock.calls[0][0].files[0] as MockFile;
    expect(file.name).toBe("祈福卡.png");
    expect(file.type).toBe("image/png");
    expect(arrayBuffer).not.toHaveBeenCalled();
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    await expect(pending).resolves.toEqual({
      status: "shared",
      message: "已開啟檔案分享。",
    });
  });

  it("returns cancelled when the user aborts the native share sheet", async () => {
    const canShare = vi.fn(() => true);
    const share = vi.fn().mockRejectedValue({ name: "AbortError" });
    installNavigator("Mozilla/5.0 Android", canShare, share);

    await expect(
      deliverCardFile({
        blob: makePng(),
        url: "blob:caller-owned",
        filename: "card.png",
      })
    ).resolves.toEqual({ status: "cancelled", message: "已取消檔案分享。" });
  });

  it("returns a manual fallback for a rejected native share", async () => {
    const canShare = vi.fn(() => true);
    const share = vi.fn().mockRejectedValue(new Error("NotAllowedError"));
    installNavigator("Mozilla/5.0 Android", canShare, share);

    const result = await deliverCardFile({
      blob: makePng(),
      url: "blob:caller-owned",
      filename: "card.png",
    });

    expect(result.status).toBe("manual");
    expect(result.message).toContain("直接分享失敗");
    expect(result.message).toContain("下載或另存");
  });

  it("does not try to open an external URL when LINE cannot share files", async () => {
    const canShare = vi.fn(() => false);
    const share = vi.fn();
    installNavigator("Mozilla/5.0 Line/14.20.0", canShare, share);
    const documentMock = {
      createElement: vi.fn(),
      body: { appendChild: vi.fn() },
    };
    vi.stubGlobal("document", documentMock);

    const result = await deliverCardFile({
      blob: makePng(),
      url: "https://public.example/card.png",
      filename: "card.png",
    });

    expect(result.status).toBe("manual");
    expect(result.message).toContain("LINE");
    expect(share).not.toHaveBeenCalled();
    expect(documentMock.createElement).not.toHaveBeenCalled();
  });

  it("uses the caller URL with a temporary desktop anchor and does not revoke it", async () => {
    installNavigator("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36");
    const { anchor, appendChild, documentMock } = installDesktopDocument();
    const revokeObjectURL = vi.fn();
    const createObjectURL = vi.fn();
    const fetchMock = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    vi.stubGlobal("fetch", fetchMock);

    const result = await deliverCardFile({
      blob: makePng(),
      url: "blob:caller-owned",
      filename: "祈福卡.pdf",
    });

    expect(result.status).toBe("download-requested");
    expect(result.message).toContain("已提出下載要求");
    expect(documentMock.createElement).toHaveBeenCalledWith("a");
    expect(appendChild).toHaveBeenCalledWith(anchor);
    expect(anchor.href).toBe("blob:caller-owned");
    expect(anchor.download).toBe("祈福卡.pdf");
    expect(anchor.click).toHaveBeenCalledTimes(1);
    expect(anchor.remove).toHaveBeenCalledTimes(1);
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
