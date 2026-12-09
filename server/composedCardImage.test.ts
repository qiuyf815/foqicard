import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getPrayerCardImageFilename,
  renderPrayerCardImage,
  type PrayerCardDownloadData,
} from "../client/src/features/portal/cardDownload";

type MockCanvasContext = {
  drawImage: ReturnType<typeof vi.fn>;
  fillRect: ReturnType<typeof vi.fn>;
  strokeRect: ReturnType<typeof vi.fn>;
  stroke: ReturnType<typeof vi.fn>;
  beginPath: ReturnType<typeof vi.fn>;
  moveTo: ReturnType<typeof vi.fn>;
  lineTo: ReturnType<typeof vi.fn>;
  bezierCurveTo: ReturnType<typeof vi.fn>;
  quadraticCurveTo: ReturnType<typeof vi.fn>;
  arc: ReturnType<typeof vi.fn>;
  save: ReturnType<typeof vi.fn>;
  restore: ReturnType<typeof vi.fn>;
  translate: ReturnType<typeof vi.fn>;
  rect: ReturnType<typeof vi.fn>;
  clip: ReturnType<typeof vi.fn>;
  fill: ReturnType<typeof vi.fn>;
  fillText: ReturnType<typeof vi.fn>;
  measureText: ReturnType<typeof vi.fn>;
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  lineCap: string;
  font: string;
  textAlign: string;
  textBaseline: string;
};

type MockCanvas = {
  width: number;
  height: number;
  getContext: ReturnType<typeof vi.fn>;
  toBlob: ReturnType<typeof vi.fn>;
};

type MockLink = {
  href: string;
  download: string;
  click: ReturnType<typeof vi.fn>;
};

const makeData = (
  overrides: Partial<PrayerCardDownloadData> = {},
): PrayerCardDownloadData => ({
  applicationNo: "APP-2026-0015",
  applicationDate: "2026-11-15",
  applicationLunarDate: "丙午年十月十六",
  applicationLunarMonth: "十月",
  cardId: "birthday",
  cardTitle: "生日祈福卡（壽星卡）",
  prayerContent: "願一切平安吉祥",
  recipientName: "王小明",
  practiceTexts: ["地藏菩薩聖號 1080 遍"],
  dedicationText: "願此功德普皆迴向",
  ...overrides,
});

const sourceBehavior = {
  shouldFail: (_src: string) => false,
};

let imageSources: string[];
let canvasContexts: MockCanvasContext[];
let canvases: MockCanvas[];
let links: MockLink[];
let canvasContextAvailable: boolean;
let toBlobReturnsNull: boolean;
let blobMimeTypes: Array<string | undefined>;
let fonts: { load: ReturnType<typeof vi.fn> };
let documentMock: {
  fonts: { load: ReturnType<typeof vi.fn> };
  createElement: ReturnType<typeof vi.fn>;
};
let createObjectURL: ReturnType<typeof vi.fn>;

function makeContext(): MockCanvasContext {
  return {
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    stroke: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn((text: string) => ({ width: Array.from(text).length * 12 })),
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 0,
    lineCap: "",
    font: "",
    textAlign: "",
    textBaseline: "",
  };
}

function makeCanvas(): MockCanvas {
  const context = makeContext();
  const canvas: MockCanvas = {
    width: 0,
    height: 0,
    getContext: vi.fn(() => (canvasContextAvailable ? context : null)),
    toBlob: vi.fn((callback: (blob: Blob | null) => void, mimeType?: string) => {
      blobMimeTypes.push(mimeType);
      callback(toBlobReturnsNull ? null : new Blob(["mock-png"], { type: "image/png" }));
    }),
  };
  canvasContexts.push(context);
  canvases.push(canvas);
  return canvas;
}

class MockImage {
  crossOrigin = "";
  naturalWidth = 2048;
  naturalHeight = 1448;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private currentSrc = "";

  get src() {
    return this.currentSrc;
  }

  set src(value: string) {
    this.currentSrc = value;
    imageSources.push(value);
    queueMicrotask(() => {
      if (sourceBehavior.shouldFail(value)) this.onerror?.();
      else this.onload?.();
    });
  }
}

function drawnTexts() {
  return canvasContexts.flatMap((context) =>
    context.fillText.mock.calls.map(([text]) => String(text)),
  );
}

beforeEach(() => {
  imageSources = [];
  canvasContexts = [];
  canvases = [];
  links = [];
  canvasContextAvailable = true;
  toBlobReturnsNull = false;
  blobMimeTypes = [];
  sourceBehavior.shouldFail = () => false;
  fonts = { load: vi.fn().mockResolvedValue(undefined) };

  documentMock = {
    fonts,
    createElement: vi.fn((tag: string) => {
      if (tag === "canvas") return makeCanvas();
      if (tag === "a") {
        const link: MockLink = { href: "", download: "", click: vi.fn() };
        links.push(link);
        return link;
      }
      throw new Error(`Unexpected element: ${tag}`);
    }),
  };

  createObjectURL = vi.fn(() => "blob:mock");
  vi.stubGlobal("Image", MockImage);
  vi.stubGlobal("document", documentMock);
  vi.stubGlobal("window", { setTimeout: vi.fn() });
  vi.stubGlobal("URL", {
    createObjectURL,
    revokeObjectURL: vi.fn(),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("renderPrayerCardImage", () => {
  it("renders birthday recipient and lunar month as PNG without download side effects", async () => {
    const data = makeData({
      recipientName: "林雅雯",
      applicationLunarMonth: "十一月",
      birthdayTemplateId: "HB02-01",
    });

    const blob = await renderPrayerCardImage(data);

    expect(blob.type).toBe("image/png");
    expect(drawnTexts()).toEqual(expect.arrayContaining(["林雅雯", "十一月"]));
    expect(documentMock.createElement.mock.calls.some(([tag]) => tag === "a")).toBe(false);
    expect(links).toHaveLength(0);
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it.each([
    ["exam", "考生王大明"],
    ["career", "事業李春華"],
    ["karmic-relief", "減災周明德"],
    ["repentance", "懺悔陳心安"],
  ] as const)("draws every character vertically for %s", async (cardId, recipientName) => {
    await renderPrayerCardImage(
      makeData({
        cardId,
        recipientName,
        repentanceTemplateId: cardId === "repentance" ? "gratitude" : undefined,
      }),
    );

    expect(drawnTexts()).toEqual(Array.from(recipientName));
  });

  it("draws the complete recipient name horizontally for deceased and health cards", async () => {
    await renderPrayerCardImage(
      makeData({ cardId: "deceased", deceasedTemplateId: "milefo", recipientName: "故人林志遠" }),
    );
    const deceasedTexts = drawnTexts();
    expect(deceasedTexts).toContain("故人林志遠");

    canvasContexts = [];
    canvases = [];
    await renderPrayerCardImage(
      makeData({ cardId: "health", recipientName: "平安健康王小明" }),
    );
    expect(drawnTexts()).toContain("平安健康王小明");
  });

  it.each([
    ["birthday", { birthdayTemplateId: "HB03-01" }, "/manus-storage/HB03-01_c99e290c.webp"],
    ["exam", {}, "/manus-storage/exam-2026_b47dfa96.webp"],
    ["career", {}, "/manus-storage/career-2026_2956b125.webp"],
    ["health", {}, "/manus-storage/health-2026_67417ff9.webp"],
    ["deceased", { deceasedTemplateId: "ksitigarbha" }, "/manus-storage/deceased-ksitigarbha_8e5c570e.webp"],
    ["karmic-relief", {}, "/manus-storage/karmic-relief-2026_c9355672.webp"],
    ["repentance", { repentanceTemplateId: "vow" }, "/manus-storage/vow-2026_c98bc56f.webp"],
  ] as const)("uses the selected fixed template asset for %s without Math.random", async (cardId, selection, expectedSource) => {
    const random = vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("template selection must not be random");
    });

    await renderPrayerCardImage(
      makeData({
        cardId,
        ...(selection as Partial<PrayerCardDownloadData>),
      }),
    );

    expect(imageSources[0]).toBe(expectedSource);
    expect(random).not.toHaveBeenCalled();
  });

  it("uses the storage URL first and the local fallback URL after one load error", async () => {
    sourceBehavior.shouldFail = (src) => src.startsWith("/manus-storage/");

    await renderPrayerCardImage(makeData({ birthdayTemplateId: "HB01-01" }));

    expect(imageSources).toEqual([
      "/manus-storage/HB01-01_ca1bd137.webp",
      "/cards/birthday-templates/HB01-01.webp",
    ]);
  });

  it("rejects after both the storage and fallback image loads fail", async () => {
    sourceBehavior.shouldFail = () => true;

    await expect(renderPrayerCardImage(makeData({ birthdayTemplateId: "HB01-01" }))).rejects.toThrow(
      "Unable to load the birthday-card template.",
    );
    expect(imageSources).toEqual([
      "/manus-storage/HB01-01_ca1bd137.webp",
      "/cards/birthday-templates/HB01-01.webp",
    ]);
  });

  it("continues with Canvas font fallbacks when document.fonts.load rejects", async () => {
    fonts.load.mockRejectedValue(new Error("font unavailable"));

    const blob = await renderPrayerCardImage(makeData({ cardId: "health" }));

    expect(blob.type).toBe("image/png");
    expect(fonts.load).toHaveBeenCalledTimes(3);
  });

  it.each(["exam", "career"] as const)("uses the loaded 120px Kai font for %s", async cardId => {
    fonts.load.mockResolvedValue([{ family: "Prayer Card Kai" }]);
    await renderPrayerCardImage(makeData({ cardId, recipientName: "王小明" }));
    expect(fonts.load).toHaveBeenCalledWith('400 120px "Prayer Card Kai"', "王小明");
    expect(canvasContexts[0].font).toContain('"Prayer Card Kai"');
    expect(parseFloat(canvasContexts[0].font.split(" ")[1])).toBeCloseTo(120 * 2048 / 3508);
    expect(drawnTexts()).toEqual(["王", "小", "明"]);
  });

  it("does not silently render exam/career names in a different font after a Kai loading failure", async () => {
    fonts.load.mockRejectedValue(new Error("font unavailable"));
    await expect(renderPrayerCardImage(makeData({ cardId: "exam" }))).rejects.toThrow("font unavailable");
    expect(canvases).toHaveLength(0);
  });

  it("requires the embedded font face to exist for the two requested cards", async () => {
    fonts.load.mockResolvedValue([]);
    await expect(renderPrayerCardImage(makeData({ cardId: "career" }))).rejects.toThrow("embedded Kai font");
  });

  it("works when the optional document.fonts API is absent", async () => {
    vi.stubGlobal("document", { ...documentMock, fonts: undefined });

    const blob = await renderPrayerCardImage(makeData());

    expect(blob.type).toBe("image/png");
  });

  it("passes image/png to toBlob and rejects when toBlob returns null", async () => {
    await renderPrayerCardImage(makeData());
    expect(blobMimeTypes).toEqual(["image/png"]);

    toBlobReturnsNull = true;
    await expect(renderPrayerCardImage(makeData())).rejects.toThrow("Unable to create a PNG image.");
    expect(blobMimeTypes).toEqual(["image/png", "image/png"]);
  });

  it("rejects when the canvas 2D context is unavailable", async () => {
    canvasContextAvailable = false;

    await expect(renderPrayerCardImage(makeData())).rejects.toThrow("Canvas is not available.");
  });

  it("rejects when document is unavailable", async () => {
    vi.stubGlobal("document", undefined);

    await expect(renderPrayerCardImage(makeData())).rejects.toThrow(
      "Card images are only available in a browser.",
    );
  });
});

describe("getPrayerCardImageFilename", () => {
  it("keeps the date and application number without putting the recipient name in the filename", () => {
    const filename = getPrayerCardImageFilename(
      makeData({
        cardTitle: "生日祈福卡（壽星卡）",
        recipientName: "不應出現在檔名的姓名",
      }),
    );

    expect(filename).toBe("生日祈福卡-2026-11-15-APP-2026-0015.png");
    expect(filename).not.toContain("不應出現在檔名的姓名");
  });
});
