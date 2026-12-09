import { describe, expect, it } from "vitest";
import {
  birthdayCardTemplates,
  calculateFittedFontSize,
  calculateDeceasedNameFontSize,
  calculateDedicatedHorizontalNameScale,
  deceasedCardTemplates,
  dedicatedTemplateCardAssets,
  examCareerCardTemplates,
  getBirthdayTemplateAsset,
  getDedicatedTemplateAsset,
  getDeceasedTemplateAsset,
  isBirthdayTemplateId,
  isDedicatedTemplateCardId,
  isDeceasedTemplateId,
  selectRandomBirthdayTemplateId,
  getExamCareerTemplateAsset,
  selectRandomDeceasedTemplateId,
  getVerticalRecipientNameLayout,
  getExamCareerRecipientNameLayout,
} from "../client/src/features/portal/cardDownload";

describe("birthday card template selection", () => {
  it.each([
    [0, "HB01-01"],
    [0.34, "HB02-01"],
    [0.67, "HB03-01"],
    [0.999, "HB03-01"],
    [1, "HB03-01"],
    [-1, "HB01-01"],
    [Number.NaN, "HB01-01"],
  ] as const)("selects the template for random sample %s", (sample, expected) => {
    expect(selectRandomBirthdayTemplateId(() => sample)).toBe(expected);
  });

  it("keeps three distinct storage and development fallback assets", () => {
    expect(birthdayCardTemplates.map((template) => template.id)).toEqual([
      "HB01-01",
      "HB02-01",
      "HB03-01",
    ]);
    expect(new Set(birthdayCardTemplates.map((template) => template.url)).size).toBe(3);
    expect(new Set(birthdayCardTemplates.map((template) => template.fallbackUrl)).size).toBe(3);
    expect(getBirthdayTemplateAsset("HB02-01").fallbackUrl).toBe(
      "/cards/birthday-templates/HB02-01.webp",
    );
  });

  it("validates persisted template IDs before reusing them", () => {
    expect(isBirthdayTemplateId("HB01-01")).toBe(true);
    expect(isBirthdayTemplateId("HB02-01")).toBe(true);
    expect(isBirthdayTemplateId("HB03-01")).toBe(true);
    expect(isBirthdayTemplateId("unknown-template")).toBe(false);
    expect(isBirthdayTemplateId(undefined)).toBe(false);
  });

  it("fits normal names and leaves extreme lengths for the shared field clipping", () => {
    expect(calculateFittedFontSize((fontSize) => fontSize * 2, 300)).toBe(50);
    expect(calculateFittedFontSize((fontSize) => fontSize * 10, 300)).toBe(30);
    expect(calculateFittedFontSize((fontSize) => fontSize * 30, 300)).toBe(24);
  });
});

describe("supplied exam and career card templates", () => {
  it("maps each card to its uploaded background and matching Preview fallback", () => {
    expect(Object.keys(examCareerCardTemplates)).toEqual(["exam", "career"]);
    expect(getExamCareerTemplateAsset("exam")).toEqual({
      url: "/manus-storage/exam-2026_b47dfa96.webp",
      fallbackUrl: "/cards/prayer-templates/exam-2026.webp",
    });
    expect(getExamCareerTemplateAsset("career")).toEqual({
      url: "/manus-storage/career-2026_2956b125.webp",
      fallbackUrl: "/cards/prayer-templates/career-2026.webp",
    });
  });

  it("keeps a short recipient name in one centered vertical column", () => {
    expect(getVerticalRecipientNameLayout("王小明")).toEqual({
      fontSize: 72,
      columns: ["王小明"],
    });
  });

  it.each(["王明", "王小明"])("enlarges the requested exam/career name %s to 120px", (name) => {
    expect(getExamCareerRecipientNameLayout(name)).toEqual({ fontSize: 120, columns: [name] });
  });

  it.each(["歐陽秀芳", "阿彌陀佛".repeat(30)])("fits all enlarged name characters in the original field: %s", (name) => {
    const layout = getExamCareerRecipientNameLayout(name);
    const lineHeight = layout.fontSize * 1.15;
    expect(layout.columns.join("")).toBe(name);
    expect((layout.columns.length - 1) * lineHeight + layout.fontSize).toBeLessThanOrEqual(122);
    expect(layout.columns.every(column => Array.from(column).length * lineHeight <= 480)).toBe(true);
  });

  it("wraps a longer name into columns that stay within the original blank field", () => {
    const layout = getVerticalRecipientNameLayout("測試居士".repeat(10));
    const rowsPerColumn = Math.floor(480 / (layout.fontSize * 1.15));
    expect(layout.columns.length).toBeGreaterThan(1);
    expect(layout.columns.every((column) => Array.from(column).length <= rowsPerColumn)).toBe(true);
    expect(layout.columns.length * layout.fontSize).toBeLessThanOrEqual(134);
  });
});

describe("health and karmic-relief fixed card templates", () => {
  it("maps each card to its uploaded background, local fallback, and measured name field", () => {
    expect(Object.keys(dedicatedTemplateCardAssets)).toEqual(["health", "karmic-relief"]);
    expect(getDedicatedTemplateAsset("health")).toEqual({
      url: "/manus-storage/health-2026_67417ff9.webp",
      fallbackUrl: "/cards/prayer-templates/health-2026.webp",
      width: 4252,
      height: 2598,
      nameColor: "#293287",
      nameField: {
        x: 3069,
        y: 1874,
        width: 564,
        height: 196,
        orientation: "horizontal",
        maxFontSize: 128,
      },
    });
    expect(getDedicatedTemplateAsset("karmic-relief")).toEqual({
      url: "/manus-storage/karmic-relief-2026_c9355672.webp",
      fallbackUrl: "/cards/prayer-templates/karmic-relief-2026.webp",
      width: 1413,
      height: 1020,
      nameColor: "#2a211d",
      nameField: {
        x: 95,
        y: 563,
        width: 84,
        height: 369,
        orientation: "vertical",
      },
    });
    expect(getDedicatedTemplateAsset("health")).toBe(getDedicatedTemplateAsset("health"));
  });

  it("identifies only the two fixed-template card IDs", () => {
    expect(isDedicatedTemplateCardId("health")).toBe(true);
    expect(isDedicatedTemplateCardId("karmic-relief")).toBe(true);
    expect(isDedicatedTemplateCardId("birthday")).toBe(false);
    expect(isDedicatedTemplateCardId("unknown-template")).toBe(false);
  });

  it("keeps short karmic-relief names in one centered vertical column", () => {
    expect(getVerticalRecipientNameLayout("王小明", 84, 369)).toEqual({
      fontSize: 72,
      columns: ["王小明"],
    });
  });

  it("uses a shared horizontal scale when a health-card name exceeds the blank field", () => {
    expect(calculateDedicatedHorizontalNameScale((fontSize) => fontSize * 20, 16, 532)).toBe(1);
    expect(calculateDedicatedHorizontalNameScale((fontSize) => fontSize * 40, 16, 532)).toBeCloseTo(0.83125);
  });
});

describe("deceased-card template selection", () => {
  it.each([
    [0, "amitabha"],
    [0.34, "ksitigarbha"],
    [0.67, "milefo"],
    [0.999, "milefo"],
    [1, "milefo"],
    [-1, "amitabha"],
    [Number.NaN, "amitabha"],
  ] as const)("selects the template for random sample %s", (sample, expected) => {
    expect(selectRandomDeceasedTemplateId(() => sample)).toBe(expected);
  });

  it("maps all three uploaded assets to their matching local Preview fallbacks", () => {
    expect(deceasedCardTemplates.map((template) => template.id)).toEqual([
      "amitabha",
      "ksitigarbha",
      "milefo",
    ]);
    expect(new Set(deceasedCardTemplates.map((template) => template.url)).size).toBe(3);
    expect(new Set(deceasedCardTemplates.map((template) => template.fallbackUrl)).size).toBe(3);
    expect(deceasedCardTemplates.map(({ id, nameField }) => [id, nameField])).toEqual([
      ["amitabha", { x: 96, y: 323, width: 254, height: 48 }],
      ["ksitigarbha", { x: 70, y: 346, width: 254, height: 48 }],
      ["milefo", { x: 64, y: 362, width: 252, height: 48 }],
    ]);
    expect(getDeceasedTemplateAsset("amitabha")).toEqual({
      id: "amitabha",
      url: "/manus-storage/deceased-amitabha_94a2f939.webp",
      fallbackUrl: "/cards/deceased-templates/deceased-amitabha.webp",
      nameColor: "#6b5c7b",
      nameField: { x: 96, y: 323, width: 254, height: 48 },
    });
    expect(getDeceasedTemplateAsset("ksitigarbha").nameColor).toBe("#236678");
    expect(getDeceasedTemplateAsset("milefo").nameColor).toBe("#287149");
  });

  it("validates persisted template IDs before reusing them", () => {
    expect(isDeceasedTemplateId("amitabha")).toBe(true);
    expect(isDeceasedTemplateId("ksitigarbha")).toBe(true);
    expect(isDeceasedTemplateId("milefo")).toBe(true);
    expect(isDeceasedTemplateId("unknown-template")).toBe(false);
    expect(isDeceasedTemplateId(undefined)).toBe(false);
  });

  it("fits typical names in the capsule and keeps extreme lengths clipped", () => {
    expect(calculateDeceasedNameFontSize((fontSize) => fontSize * 2)).toBe(40);
    expect(calculateDeceasedNameFontSize((fontSize) => fontSize * 10)).toBe(22);
    expect(calculateDeceasedNameFontSize((fontSize) => fontSize * 30)).toBe(14);
  });
});
