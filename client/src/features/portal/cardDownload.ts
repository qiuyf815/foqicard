import type { PrayerCardId } from "../../../../shared/prayerCards";
import { getRepentanceTemplateAsset, type RepentanceTemplateId } from "./repentanceTemplates";

export const birthdayCardTemplates = [
  {
    id: "HB01-01",
    url: "/foqicard/cards/HB01-01_ca1bd137.webp",
    fallbackUrl: "/foqicard/cards/birthday-templates/HB01-01.webp",
  },
  {
    id: "HB02-01",
    url: "/foqicard/cards/HB02-01_691ab045.webp",
    fallbackUrl: "/foqicard/cards/birthday-templates/HB02-01.webp",
  },
  {
    id: "HB03-01",
    url: "/foqicard/cards/HB03-01_c99e290c.webp",
    fallbackUrl: "/foqicard/cards/birthday-templates/HB03-01.webp",
  },
] as const;

export type BirthdayCardTemplateId = (typeof birthdayCardTemplates)[number]["id"];

export const examCareerCardTemplates = {
  exam: {
    url: "/foqicard/cards/exam-2026_b47dfa96.webp",
    fallbackUrl: "/foqicard/cards/prayer-templates/exam-2026.webp",
  },
  career: {
    url: "/foqicard/cards/career-2026_2956b125.webp",
    fallbackUrl: "/foqicard/cards/prayer-templates/career-2026.webp",
  },
} as const;

export type ExamCareerCardId = keyof typeof examCareerCardTemplates;

export function isExamCareerCardId(value: PrayerCardId): value is ExamCareerCardId {
  return value === "exam" || value === "career";
}

export function getExamCareerTemplateAsset(cardId: ExamCareerCardId) {
  return examCareerCardTemplates[cardId];
}

export const deceasedCardTemplates = [
  {
    id: "amitabha",
    url: "/foqicard/cards/deceased-amitabha_94a2f939.webp",
    fallbackUrl: "/foqicard/cards/deceased-templates/deceased-amitabha.webp",
    nameColor: "#6b5c7b",
    nameField: { x: 96, y: 323, width: 254, height: 48 },
  },
  {
    id: "ksitigarbha",
    url: "/foqicard/cards/deceased-ksitigarbha_8e5c570e.webp",
    fallbackUrl: "/foqicard/cards/deceased-templates/deceased-ksitigarbha.webp",
    nameColor: "#236678",
    nameField: { x: 70, y: 346, width: 254, height: 48 },
  },
  {
    id: "milefo",
    url: "/foqicard/cards/deceased-milefo_bbb9c451.webp",
    fallbackUrl: "/foqicard/cards/deceased-templates/deceased-milefo.webp",
    nameColor: "#287149",
    nameField: { x: 64, y: 362, width: 252, height: 48 },
  },
] as const;

export type DeceasedCardTemplateId = (typeof deceasedCardTemplates)[number]["id"];

export function getDeceasedTemplateAsset(templateId?: DeceasedCardTemplateId) {
  return deceasedCardTemplates.find((template) => template.id === templateId) ?? deceasedCardTemplates[0];
}

export function isDeceasedTemplateId(value: unknown): value is DeceasedCardTemplateId {
  return deceasedCardTemplates.some((template) => template.id === value);
}

export function selectRandomDeceasedTemplateId(random: () => number = Math.random): DeceasedCardTemplateId {
  const sample = random();
  const bounded = Number.isFinite(sample) ? Math.max(0, Math.min(sample, 1 - Number.EPSILON)) : 0;
  return deceasedCardTemplates[Math.floor(bounded * deceasedCardTemplates.length)].id;
}

export function calculateDeceasedNameFontSize(
  measureText: (fontSize: number) => number,
  maxWidth = 232,
  maxHeight = 40,
) {
  let fontSize = Math.min(maxHeight, 44);
  while (fontSize > 14) {
    if (measureText(fontSize) <= maxWidth) return fontSize;
    fontSize -= 2;
  }
  return 14;
}

export function getDeceasedNameFontSize(text: string, maxWidth = 232, maxHeight = 40) {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return maxHeight;
  return calculateDeceasedNameFontSize((fontSize) => {
    context.font = `700 ${fontSize}px ${bodyFont}`;
    return context.measureText(text).width;
  }, maxWidth, maxHeight);
}

export type DedicatedTemplateCardId = Extract<PrayerCardId, "health" | "karmic-relief">;

type DedicatedTemplateAsset = {
  url: string;
  fallbackUrl: string;
  width: number;
  height: number;
  nameColor: string;
  nameField: {
    x: number;
    y: number;
    width: number;
    height: number;
    orientation: "horizontal" | "vertical";
    maxFontSize?: number;
  };
};

export const dedicatedTemplateCardAssets: Record<DedicatedTemplateCardId, DedicatedTemplateAsset> = {
  health: {
    url: "/foqicard/cards/health-2026_67417ff9.webp",
    fallbackUrl: "/foqicard/cards/prayer-templates/health-2026.webp",
    width: 4252,
    height: 2598,
    nameColor: "#293287",
    nameField: { x: 3069, y: 1874, width: 564, height: 196, orientation: "horizontal", maxFontSize: 128 },
  },
  "karmic-relief": {
    url: "/foqicard/cards/karmic-relief-2026_c9355672.webp",
    fallbackUrl: "/foqicard/cards/prayer-templates/karmic-relief-2026.webp",
    width: 1413,
    height: 1020,
    nameColor: "#2a211d",
    nameField: { x: 95, y: 563, width: 84, height: 369, orientation: "vertical" },
  },
};

export function isDedicatedTemplateCardId(value: unknown): value is DedicatedTemplateCardId {
  return value === "health" || value === "karmic-relief";
}

export function getDedicatedTemplateAsset(cardId: DedicatedTemplateCardId) {
  return dedicatedTemplateCardAssets[cardId];
}

export function isBirthdayTemplateId(value: unknown): value is BirthdayCardTemplateId {
  return birthdayCardTemplates.some((template) => template.id === value);
}

export function getBirthdayTemplateAsset(templateId?: BirthdayCardTemplateId) {
  return birthdayCardTemplates.find((template) => template.id === templateId) ?? birthdayCardTemplates[0];
}

export function selectRandomBirthdayTemplateId(random: () => number = Math.random): BirthdayCardTemplateId {
  const sample = random();
  const bounded = Number.isFinite(sample) ? Math.max(0, Math.min(sample, 1 - Number.EPSILON)) : 0;
  return birthdayCardTemplates[Math.floor(bounded * birthdayCardTemplates.length)].id;
}

export type PrayerCardDownloadData = {
  isSimulation?: boolean;
  applicationNo: string;
  applicationDate: string;
  applicationLunarDate: string;
  applicationLunarMonth: string;
  cardId: PrayerCardId;
  cardTitle: string;
  prayerContent: string;
  recipientName: string;
  birthdayTemplateId?: BirthdayCardTemplateId;
  deceasedTemplateId?: DeceasedCardTemplateId;
  repentanceTemplateId?: RepentanceTemplateId;
  practiceTexts: string[];
  dedicationText: string;
};

const cardColors: Record<PrayerCardId, { accent: string; pale: string }> = {
  birthday: { accent: "#a94450", pale: "#f8e8e8" },
  exam: { accent: "#3e638f", pale: "#e9f0f8" },
  career: { accent: "#99583f", pale: "#f5eae2" },
  health: { accent: "#52715d", pale: "#eaf1e9" },
  deceased: { accent: "#8a6a39", pale: "#f3eedf" },
  "karmic-relief": { accent: "#79583e", pale: "#f1e9dc" },
  repentance: { accent: "#a94450", pale: "#f8e8e8" },
};

const canvasFont = '"Noto Serif TC", "PingFang TC", "Microsoft JhengHei", serif';
const bodyFont = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
export const examCareerKaiFont = '"Prayer Card Kai", "DFKai-SB", "BiauKai", KaiTi, serif';

function loadTemplateImage(template: { url: string; fallbackUrl: string }, errorMessage: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    let triedFallback = false;
    image.onload = () => resolve(image);
    image.onerror = () => {
      if (!triedFallback) {
        triedFallback = true;
        image.src = template.fallbackUrl;
        return;
      }
      reject(new Error(errorMessage));
    };
    image.src = template.url;
  });
}

function loadBirthdayTemplate(templateId?: BirthdayCardTemplateId) {
  return loadTemplateImage(getBirthdayTemplateAsset(templateId), "Unable to load the birthday-card template.");
}

export function getVerticalRecipientNameLayout(text: string, fieldWidth = 134, fieldHeight = 480) {
  const characters = Array.from(text);
  const characterCount = Math.max(characters.length, 1);
  let fontSize = 72;
  for (; fontSize > 16; fontSize -= 2) {
    const rowsPerColumn = Math.max(1, Math.floor(fieldHeight / (fontSize * 1.15)));
    const columnCount = Math.ceil(characterCount / rowsPerColumn);
    if (columnCount * fontSize <= fieldWidth) break;
  }

  const lineHeight = fontSize * 1.15;
  const rowsPerColumn = Math.max(1, Math.floor(fieldHeight / lineHeight));
  const columns: string[] = [];
  for (let start = 0; start < characters.length; start += rowsPerColumn) {
    columns.push(characters.slice(start, start + rowsPerColumn).join(""));
  }
  return { fontSize, columns: columns.length ? columns : [""] };
}

// A separate layout preserves all other card types' established typography.
export function getExamCareerRecipientNameLayout(text: string) {
  const characters = Array.from(text);
  const count = Math.max(characters.length, 1);
  const usableWidth = 122;
  const usableHeight = 480;
  let fontSize = 120;
  for (; fontSize > 12; fontSize -= 2) {
    const lineHeight = fontSize * 1.15;
    const rows = Math.max(1, Math.floor(usableHeight / lineHeight));
    const columns = Math.ceil(count / rows);
    if ((columns - 1) * lineHeight + fontSize <= usableWidth) break;
  }
  const rows = Math.max(1, Math.floor(usableHeight / (fontSize * 1.15)));
  const columns: string[] = [];
  for (let start = 0; start < characters.length; start += rows) {
    columns.push(characters.slice(start, start + rows).join(""));
  }
  return { fontSize, columns: columns.length ? columns : [""] };
}

export function calculateDedicatedHorizontalNameFontSize(
  measureText: (fontSize: number) => number,
  maxWidth: number,
  maxHeight: number,
  preferredFontSize = 128,
) {
  let fontSize = Math.min(preferredFontSize, maxHeight * 0.66);
  while (fontSize > 16 && measureText(fontSize) > maxWidth) fontSize -= 2;
  return Math.max(16, fontSize);
}

export function getDedicatedTemplateNameFontSize(text: string, cardId: DedicatedTemplateCardId) {
  const template = getDedicatedTemplateAsset(cardId);
  const field = template.nameField;
  if (field.orientation === "vertical") {
    return getVerticalRecipientNameLayout(text, field.width, field.height).fontSize;
  }

  const context = document.createElement("canvas").getContext("2d");
  if (!context) return Math.min(field.maxFontSize ?? 128, field.height * 0.66);
  return calculateDedicatedHorizontalNameFontSize((fontSize) => {
    context.font = `700 ${fontSize}px ${canvasFont}`;
    return context.measureText(text).width;
  }, field.width - 32, field.height, field.maxFontSize ?? 128);
}

export function calculateDedicatedHorizontalNameScale(
  measureText: (fontSize: number) => number,
  fontSize: number,
  maxWidth: number,
) {
  const measuredWidth = measureText(fontSize);
  if (measuredWidth <= maxWidth || measuredWidth <= 0) return 1;
  return maxWidth / measuredWidth;
}

export function getDedicatedTemplateNameHorizontalScale(text: string, cardId: DedicatedTemplateCardId) {
  const template = getDedicatedTemplateAsset(cardId);
  const field = template.nameField;
  if (field.orientation !== "horizontal") return 1;

  const context = document.createElement("canvas").getContext("2d");
  if (!context) return 1;
  const fontSize = getDedicatedTemplateNameFontSize(text, cardId);
  return calculateDedicatedHorizontalNameScale((size) => {
    context.font = `700 ${size}px ${canvasFont}`;
    return context.measureText(text).width;
  }, fontSize, field.width - 32);
}

export function calculateFittedFontSize(measureText: (fontSize: number) => number, maxWidth: number) {
  let fontSize = 50;
  while (fontSize > 24) {
    if (measureText(fontSize) <= maxWidth) return fontSize;
    fontSize -= 2;
  }
  return 24;
}

function fitTextToWidth(context: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const fontSize = calculateFittedFontSize((fontSize) => {
    context.font = `700 ${fontSize}px ${bodyFont}`;
    return context.measureText(text).width;
  }, maxWidth);
  context.font = `700 ${fontSize}px ${bodyFont}`;
  return fontSize;
}

export function getBirthdayNameFontSize(text: string, maxWidth = 300) {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return 50;
  return fitTextToWidth(context, text, maxWidth);
}

function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];
  let line = "";
  for (const character of Array.from(text)) {
    const next = line + character;
    if (line && context.measureText(next).width > maxWidth) {
      lines.push(line);
      line = character;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function drawWrappedText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  font: string,
  color: string,
) {
  context.font = font;
  context.fillStyle = color;
  context.textAlign = "left";
  const lines = wrapText(context, text, maxWidth);
  lines.forEach((line, index) => context.fillText(line, x, y + index * lineHeight));
  return y + lines.length * lineHeight;
}

function drawLotusMark(context: CanvasRenderingContext2D, color: string) {
  context.save();
  context.translate(600, 155);
  context.strokeStyle = color;
  context.lineWidth = 4;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(0, 34);
  context.bezierCurveTo(-72, -5, -80, -58, 0, -90);
  context.bezierCurveTo(80, -58, 72, -5, 0, 34);
  context.moveTo(0, 34);
  context.bezierCurveTo(-50, 6, -122, -7, -121, -51);
  context.bezierCurveTo(-72, -57, -28, -17, 0, 34);
  context.moveTo(0, 34);
  context.bezierCurveTo(50, 6, 122, -7, 121, -51);
  context.bezierCurveTo(72, -57, 28, -17, 0, 34);
  context.moveTo(-72, 46);
  context.quadraticCurveTo(0, 68, 72, 46);
  context.stroke();
  context.restore();
}

function canvasToPngBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Unable to create a PNG image."));
        return;
      }
      resolve(blob);
    }, "image/png");
  });
}

export function getPrayerCardImageFilename(data: PrayerCardDownloadData) {
  const fileLabel = data.cardTitle.split(/[（(]/)[0].trim() || "祈福卡";
  return `${fileLabel}-${data.applicationDate}-${data.applicationNo}.png`;
}

export async function renderPrayerCardImage(data: PrayerCardDownloadData): Promise<Blob> {
  if (typeof document === "undefined") throw new Error("Card images are only available in a browser.");

  // The preview now renders immediately on arrival, so load the same fonts before drawing.
  // If custom fonts fail, Canvas can still use the existing system-font fallbacks.
  if (document.fonts) {
    await Promise.allSettled([
      document.fonts.load('700 50px "Noto Sans TC"', data.recipientName + data.applicationLunarMonth),
      document.fonts.load('600 72px "Noto Serif TC"', data.recipientName),
      document.fonts.load('700 128px "Noto Serif TC"', data.recipientName),
    ]);
    if (isExamCareerCardId(data.cardId)) {
      const faces = await document.fonts.load('400 120px "Prayer Card Kai"', data.recipientName);
      if (Array.isArray(faces) && faces.length === 0) {
        throw new Error("The embedded Kai font is unavailable. Please retry loading the card.");
      }
    }
  }

  if (data.cardId === "birthday") {
    const image = await loadBirthdayTemplate(data.birthdayTemplateId);
    const birthdayCanvas = document.createElement("canvas");
    birthdayCanvas.width = image.naturalWidth || 2048;
    birthdayCanvas.height = image.naturalHeight || 1450;
    const birthdayContext = birthdayCanvas.getContext("2d");
    if (!birthdayContext) throw new Error("Canvas is not available.");
    birthdayContext.drawImage(image, 0, 0, birthdayCanvas.width, birthdayCanvas.height);
    const scaleX = birthdayCanvas.width / 2048;
    const scaleY = birthdayCanvas.height / 1450;

    // Replace only the example recipient name after "雲端般若學員".
    birthdayContext.fillStyle = "#fff4e6";
    birthdayContext.fillRect(1595 * scaleX, 764 * scaleY, 335 * scaleX, 74 * scaleY);
    birthdayContext.textAlign = "left";
    birthdayContext.textBaseline = "middle";
    birthdayContext.fillStyle = "#8b7139";
    fitTextToWidth(birthdayContext, data.recipientName, 300 * scaleX);
    birthdayContext.save();
    birthdayContext.beginPath();
    birthdayContext.rect(1595 * scaleX, 764 * scaleY, 335 * scaleX, 74 * scaleY);
    birthdayContext.clip();
    birthdayContext.fillText(data.recipientName, 1610 * scaleX, 801 * scaleY);
    birthdayContext.restore();
    birthdayContext.textAlign = "center";
    birthdayContext.fillStyle = "#8b7139";
    fitTextToWidth(birthdayContext, data.applicationLunarMonth, 140 * scaleX);
    birthdayContext.fillText(data.applicationLunarMonth, 1317 * scaleX, 947 * scaleY);
    return canvasToPngBlob(birthdayCanvas);
  }

  if (isExamCareerCardId(data.cardId)) {
    const template = getExamCareerTemplateAsset(data.cardId);
    const image = await loadTemplateImage(template, "Unable to load the prayer-card template.");
    const templateCanvas = document.createElement("canvas");
    templateCanvas.width = image.naturalWidth || 2048;
    templateCanvas.height = image.naturalHeight || 1448;
    const templateContext = templateCanvas.getContext("2d");
    if (!templateContext) throw new Error("Canvas is not available.");
    templateContext.drawImage(image, 0, 0, templateCanvas.width, templateCanvas.height);

    const field = { x: 165, y: 1305, width: 134, height: 480 };
    const scaleX = templateCanvas.width / 3508;
    const scaleY = templateCanvas.height / 2480;
    const fieldX = field.x * scaleX;
    const fieldY = field.y * scaleY;
    const fieldWidth = field.width * scaleX;
    const fieldHeight = field.height * scaleY;
    const nameLayout = getExamCareerRecipientNameLayout(data.recipientName);
    const fontSize = nameLayout.fontSize * scaleX;
    const lineHeight = fontSize * 1.15;

    templateContext.save();
    templateContext.beginPath();
    templateContext.rect(fieldX, fieldY, fieldWidth, fieldHeight);
    templateContext.clip();
    templateContext.font = `400 ${fontSize}px ${examCareerKaiFont}`;
    templateContext.fillStyle = "#15120f";
    templateContext.textAlign = "center";
    templateContext.textBaseline = "middle";
    nameLayout.columns.forEach((column, columnIndex) => {
      const x = fieldX + fieldWidth / 2 + ((nameLayout.columns.length - 1) / 2 - columnIndex) * lineHeight;
      const characters = Array.from(column);
      const columnHeight = characters.length * lineHeight;
      const firstY = fieldY + (fieldHeight - columnHeight) / 2 + lineHeight / 2;
      characters.forEach((character, rowIndex) => {
        templateContext.fillText(character, x, firstY + rowIndex * lineHeight);
      });
    });
    templateContext.restore();
    return canvasToPngBlob(templateCanvas);
  }

  if (data.cardId === "deceased") {
    const template = getDeceasedTemplateAsset(data.deceasedTemplateId);
    const image = await loadTemplateImage(template, "Unable to load the deceased-card template.");
    const deceasedCanvas = document.createElement("canvas");
    deceasedCanvas.width = image.naturalWidth || 1376;
    deceasedCanvas.height = image.naturalHeight || 768;
    const deceasedContext = deceasedCanvas.getContext("2d");
    if (!deceasedContext) throw new Error("Canvas is not available.");
    deceasedContext.drawImage(image, 0, 0, deceasedCanvas.width, deceasedCanvas.height);

    const nameField = template.nameField;
    const scaleX = deceasedCanvas.width / 1376;
    const scaleY = deceasedCanvas.height / 768;
    const fontSize = calculateDeceasedNameFontSize((size) => {
      deceasedContext.font = `700 ${size * scaleX}px ${bodyFont}`;
      return deceasedContext.measureText(data.recipientName).width;
    }, (nameField.width - 16) * scaleX, (nameField.height - 8) * scaleY);

    deceasedContext.save();
    deceasedContext.beginPath();
    deceasedContext.rect(
      nameField.x * scaleX,
      nameField.y * scaleY,
      nameField.width * scaleX,
      nameField.height * scaleY,
    );
    deceasedContext.clip();
    deceasedContext.font = `700 ${fontSize * scaleX}px ${bodyFont}`;
    deceasedContext.fillStyle = template.nameColor;
    deceasedContext.textAlign = "center";
    deceasedContext.textBaseline = "middle";
    deceasedContext.fillText(
      data.recipientName,
      (nameField.x + nameField.width / 2) * scaleX,
      (nameField.y + nameField.height / 2) * scaleY,
    );
    deceasedContext.restore();
    return canvasToPngBlob(deceasedCanvas);
  }

  if (isDedicatedTemplateCardId(data.cardId) || data.cardId === "repentance") {
    const template = data.cardId === "repentance"
      ? getRepentanceTemplateAsset(data.repentanceTemplateId)
      : getDedicatedTemplateAsset(data.cardId);
    const image = await loadTemplateImage(template, "Unable to load the prayer-card template.");
    const dedicatedCanvas = document.createElement("canvas");
    dedicatedCanvas.width = image.naturalWidth || template.width;
    dedicatedCanvas.height = image.naturalHeight || template.height;
    const dedicatedContext = dedicatedCanvas.getContext("2d");
    if (!dedicatedContext) throw new Error("Canvas is not available.");
    dedicatedContext.drawImage(image, 0, 0, dedicatedCanvas.width, dedicatedCanvas.height);

    const field = template.nameField;
    const scaleX = dedicatedCanvas.width / template.width;
    const scaleY = dedicatedCanvas.height / template.height;
    const fieldX = field.x * scaleX;
    const fieldY = field.y * scaleY;
    const fieldWidth = field.width * scaleX;
    const fieldHeight = field.height * scaleY;

    dedicatedContext.save();
    dedicatedContext.beginPath();
    dedicatedContext.rect(fieldX, fieldY, fieldWidth, fieldHeight);
    dedicatedContext.clip();
    dedicatedContext.fillStyle = template.nameColor;
    dedicatedContext.textAlign = "center";
    dedicatedContext.textBaseline = "middle";

    if (field.orientation === "horizontal" && isDedicatedTemplateCardId(data.cardId)) {
      const fontSize = getDedicatedTemplateNameFontSize(data.recipientName, data.cardId) * scaleX;
      dedicatedContext.font = `700 ${fontSize}px ${canvasFont}`;
      dedicatedContext.fillText(
        data.recipientName,
        fieldX + fieldWidth / 2,
        fieldY + fieldHeight / 2,
        Math.max(1, fieldWidth - 32 * scaleX),
      );
    } else {
      const nameLayout = getVerticalRecipientNameLayout(data.recipientName, field.width, field.height);
      const fontSize = nameLayout.fontSize * scaleX;
      const lineHeight = fontSize * 1.15;
      dedicatedContext.font = `700 ${fontSize}px ${canvasFont}`;
      nameLayout.columns.forEach((column, columnIndex) => {
        const x = fieldX + fieldWidth / 2 + ((nameLayout.columns.length - 1) / 2 - columnIndex) * lineHeight;
        const characters = Array.from(column);
        const columnHeight = characters.length * lineHeight;
        const firstY = fieldY + (fieldHeight - columnHeight) / 2 + lineHeight / 2;
        characters.forEach((character, rowIndex) => {
          dedicatedContext.fillText(character, x, firstY + rowIndex * lineHeight);
        });
      });
    }

    dedicatedContext.restore();
    return canvasToPngBlob(dedicatedCanvas);
  }

  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 2200;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available.");

  // Keep the generic renderer available for future card IDs with a configured fallback color.
  const genericCardId = data.cardId as PrayerCardId;
  const colors = cardColors[genericCardId];
  context.fillStyle = "#f7f2e8";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#fffdf8";
  context.fillRect(44, 44, 1112, 2112);
  context.strokeStyle = "#d8c7a6";
  context.lineWidth = 3;
  context.strokeRect(66, 66, 1068, 2068);
  context.fillStyle = colors.pale;
  context.fillRect(67, 67, 1066, 22);
  context.fillStyle = colors.accent;
  context.fillRect(67, 67, 270, 22);

  drawLotusMark(context, colors.accent);
  context.textAlign = "center";
  context.fillStyle = "#5c4b37";
  context.font = `600 30px ${bodyFont}`;
  context.fillText("佛光普照・祈福卡", 600, 245);
  context.fillStyle = colors.accent;
  context.font = `600 51px ${canvasFont}`;
  const titleLines = wrapText(context, data.cardTitle, 970);
  let cursor = 330;
  titleLines.forEach((line) => {
    context.fillText(line, 600, cursor);
    cursor += 68;
  });

  context.fillStyle = "#7b6d58";
  context.font = `600 23px ${bodyFont}`;
  context.fillText("祈福內容", 600, cursor + 13);
  context.fillStyle = "#3f3a32";
  context.font = `30px ${bodyFont}`;
  const contentLines = wrapText(context, data.prayerContent, 930);
  cursor += 68;
  contentLines.forEach((line) => {
    context.fillText(line, 600, cursor);
    cursor += 44;
  });

  cursor += 20;
  context.strokeStyle = "#e6dcc9";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(150, cursor);
  context.lineTo(1050, cursor);
  context.stroke();
  cursor += 65;

  context.fillStyle = colors.accent;
  context.font = `600 24px ${bodyFont}`;
  context.fillText("祈福對象", 600, cursor);
  cursor += 65;
  context.fillStyle = "#342f28";
  context.font = `600 46px ${canvasFont}`;
  const recipientLines = wrapText(context, data.recipientName, 930);
  recipientLines.forEach((line) => {
    context.fillText(line, 600, cursor);
    cursor += 60;
  });

  cursor += 34;
  context.textAlign = "left";
  context.fillStyle = colors.accent;
  context.font = `600 24px ${bodyFont}`;
  context.fillText("所選功課", 150, cursor);
  cursor += 46;
  for (const [index, text] of data.practiceTexts.entries()) {
    context.fillStyle = colors.accent;
    context.beginPath();
    context.arc(166, cursor - 8, 14, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#fffdf8";
    context.font = `600 15px ${bodyFont}`;
    context.textAlign = "center";
    context.fillText(String(index + 1), 166, cursor - 3);
    cursor = drawWrappedText(context, text, 200, cursor, 850, 40, `26px ${bodyFont}`, "#3f3a32") + 14;
  }

  cursor += 14;
  context.textAlign = "left";
  context.fillStyle = colors.accent;
  context.font = `600 24px ${bodyFont}`;
  context.fillText("迴向", 150, cursor);
  cursor += 45;
  cursor = drawWrappedText(context, data.dedicationText, 150, cursor, 900, 39, `25px ${bodyFont}`, "#3f3a32");

  const footerTop = Math.max(cursor + 70, 1550);
  context.fillStyle = colors.pale;
  context.fillRect(110, footerTop - 35, 980, 190);
  context.textAlign = "center";
  context.fillStyle = "#76664e";
  context.font = `500 22px ${bodyFont}`;
  context.fillText(`申請日期：${data.applicationDate}`, 600, footerTop + 15);
  context.fillStyle = colors.accent;
  context.font = `600 29px ${canvasFont}`;
  context.fillText(data.applicationLunarDate, 600, footerTop + 66);
  context.fillStyle = "#746b5d";
  context.font = `20px ${bodyFont}`;
  context.fillText(`申請編號：${data.applicationNo}`, 600, footerTop + 120);
  context.fillStyle = "#887d6a";
  context.font = `18px ${bodyFont}`;
  context.fillText("願此善念，隨喜迴向", 600, footerTop + 185);

  return canvasToPngBlob(canvas);
}

// Preserve the original download API for callers outside the composed preview.
export async function downloadPrayerCardImage(data: PrayerCardDownloadData) {
  const blob = await renderPrayerCardImage(data);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = getPrayerCardImageFilename(data);
  try {
    link.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
