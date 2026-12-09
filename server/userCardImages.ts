import { createHash } from "node:crypto";
import type { Express, Request, Response } from "express";
import sharp from "sharp";
import { MAX_CARD_PNG_BYTES } from "../shared/userCards";
import { requireLineOwner } from "./lineIdentity";
import { getPrivateCardImage, getPublicCardImage } from "./userCardsDb";

export const MAX_CARD_IMAGE_PIXELS = 8_000_000;
export const MAX_PREVIEW_JPEG_BYTES = 1024 * 1024;
export const MAX_PREVIEW_DIMENSION = 600;

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const PREVIEW_QUALITIES = [82, 76, 70, 64, 58, 50] as const;

export class InvalidCardImageError extends Error {
  constructor() {
    super("Invalid card image");
    this.name = "InvalidCardImageError";
  }
}

export type CardImageAsset = {
  originalPng: Buffer;
  previewJpeg: Buffer;
  originalSha256: string;
};

function isPngSignature(value: Buffer): boolean {
  return (
    value.length >= PNG_SIGNATURE.length &&
    PNG_SIGNATURE.equals(value.subarray(0, PNG_SIGNATURE.length))
  );
}

function imagePipeline(input: Buffer) {
  return sharp(input, {
    limitInputPixels: MAX_CARD_IMAGE_PIXELS,
    failOn: "error",
  });
}

function digest(value: Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

/**
 * Decode and validate an uploaded PNG before persisting anything. The exact
 * input bytes are retained as the original; the preview is a derived JPEG and
 * is never used as a replacement for the original card.
 */
export async function validateAndBuildCardImage(
  input: Buffer
): Promise<CardImageAsset> {
  if (
    !Buffer.isBuffer(input) ||
    input.length < PNG_SIGNATURE.length ||
    input.length > MAX_CARD_PNG_BYTES
  ) {
    throw new InvalidCardImageError();
  }
  if (!isPngSignature(input)) throw new InvalidCardImageError();

  try {
    const source = imagePipeline(input);
    const metadata = await source.metadata();
    if (
      metadata.format !== "png" ||
      !Number.isInteger(metadata.width) ||
      !Number.isInteger(metadata.height) ||
      metadata.width < 1 ||
      metadata.height < 1 ||
      metadata.width * metadata.height > MAX_CARD_IMAGE_PIXELS
    ) {
      throw new InvalidCardImageError();
    }

    // metadata() parses the header; a full PNG encode forces sharp/libvips to
    // decode all pixel data and catches truncated/corrupt IDAT chunks.
    await source.clone().png().toBuffer();

    let previewJpeg: Buffer | undefined;
    for (const quality of PREVIEW_QUALITIES) {
      const candidate = await imagePipeline(input)
        .resize({
          width: MAX_PREVIEW_DIMENSION,
          height: MAX_PREVIEW_DIMENSION,
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality, mozjpeg: true })
        .toBuffer();
      if (candidate.length <= MAX_PREVIEW_JPEG_BYTES) {
        previewJpeg = candidate;
        break;
      }
    }
    if (!previewJpeg) throw new InvalidCardImageError();

    const previewMetadata = await sharp(previewJpeg, {
      failOn: "error",
    }).metadata();
    if (
      previewMetadata.format !== "jpeg" ||
      !Number.isInteger(previewMetadata.width) ||
      !Number.isInteger(previewMetadata.height) ||
      previewMetadata.width < 1 ||
      previewMetadata.height < 1 ||
      previewMetadata.width > MAX_PREVIEW_DIMENSION ||
      previewMetadata.height > MAX_PREVIEW_DIMENSION
    ) {
      throw new InvalidCardImageError();
    }

    return {
      originalPng: Buffer.from(input),
      previewJpeg,
      originalSha256: digest(input),
    };
  } catch (error) {
    if (error instanceof InvalidCardImageError) throw error;
    throw new InvalidCardImageError();
  }
}

export function decodePngBase64(value: string): Buffer {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(value)
  ) {
    throw new InvalidCardImageError();
  }
  const decoded = Buffer.from(value, "base64");
  if (
    decoded.length === 0 ||
    decoded.length > MAX_CARD_PNG_BYTES ||
    decoded.toString("base64") !== value
  ) {
    throw new InvalidCardImageError();
  }
  return decoded;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function imageHeaders(
  contentType: "image/png" | "image/jpeg",
  filename: string
) {
  return {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Content-Type": contentType,
    "Content-Disposition": `inline; filename="${filename}"`,
  };
}

function sendNotFound(res: Response) {
  res
    .status(404)
    .set({
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    })
    .send("Not found");
}

function sendAuthFailure(res: Response) {
  res
    .status(401)
    .set({
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    })
    .send("Authentication required");
}

async function ownerForRequest(
  req: Request,
  res: Response
): Promise<string | undefined> {
  try {
    return await requireLineOwner(req);
  } catch {
    sendAuthFailure(res);
    return undefined;
  }
}

/**
 * Register before the SPA fallback. Private URLs authenticate on every
 * request; public URLs authenticate only the short-lived, digest-backed
 * capability and never redirect to storage or expose SDK/provider errors.
 */
export function registerUserCardImageRoutes(app: Express): void {
  app.get("/api/my-cards/:id/image", async (req, res) => {
    const ownerKey = await ownerForRequest(req, res);
    if (!ownerKey) return;
    const id = req.params.id;
    if (!UUID_PATTERN.test(id)) return sendNotFound(res);
    try {
      const image = await getPrivateCardImage(ownerKey, id, "original");
      if (!image) return sendNotFound(res);
      return res
        .status(200)
        .set(imageHeaders("image/png", "prayer-card.png"))
        .send(image);
    } catch {
      return sendNotFound(res);
    }
  });

  app.get("/api/my-cards/:id/preview", async (req, res) => {
    const ownerKey = await ownerForRequest(req, res);
    if (!ownerKey) return;
    const id = req.params.id;
    if (!UUID_PATTERN.test(id)) return sendNotFound(res);
    try {
      const image = await getPrivateCardImage(ownerKey, id, "preview");
      if (!image) return sendNotFound(res);
      return res
        .status(200)
        .set(imageHeaders("image/jpeg", "prayer-card-preview.jpg"))
        .send(image);
    } catch {
      return sendNotFound(res);
    }
  });

  app.get("/api/card-shares/:token/original.png", async (req, res) => {
    try {
      const image = await getPublicCardImage(req.params.token, "original");
      if (!image) return sendNotFound(res);
      return res
        .status(200)
        .set(imageHeaders("image/png", "prayer-card.png"))
        .send(image);
    } catch {
      return sendNotFound(res);
    }
  });

  app.get("/api/card-shares/:token/preview.jpg", async (req, res) => {
    try {
      const image = await getPublicCardImage(req.params.token, "preview");
      if (!image) return sendNotFound(res);
      return res
        .status(200)
        .set(imageHeaders("image/jpeg", "prayer-card-preview.jpg"))
        .send(image);
    } catch {
      return sendNotFound(res);
    }
  });
}
