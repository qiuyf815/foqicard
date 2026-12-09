import { createHash } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  decodePngBase64,
  InvalidCardImageError,
  MAX_CARD_IMAGE_PIXELS,
  MAX_PREVIEW_DIMENSION,
  MAX_PREVIEW_JPEG_BYTES,
  validateAndBuildCardImage,
} from "./userCardImages";

function sha256(value: Buffer) {
  return createHash("sha256").update(value).digest("hex");
}

describe("private card PNG validation", () => {
  it("retains the exact complete PNG while creating a bounded JPEG preview", async () => {
    const original = await sharp({
      create: { width: 1200, height: 800, channels: 4, background: { r: 220, g: 180, b: 120, alpha: 1 } },
    }).png().toBuffer();

    const asset = await validateAndBuildCardImage(original);
    const previewMetadata = await sharp(asset.previewJpeg).metadata();

    expect(asset.originalPng.equals(original)).toBe(true);
    expect(asset.originalSha256).toBe(sha256(original));
    expect(previewMetadata.format).toBe("jpeg");
    expect(Math.max(previewMetadata.width ?? 0, previewMetadata.height ?? 0)).toBeLessThanOrEqual(MAX_PREVIEW_DIMENSION);
    expect(asset.previewJpeg.length).toBeLessThanOrEqual(MAX_PREVIEW_JPEG_BYTES);
  });

  it("rejects JPEG bytes, truncated PNGs, oversized payloads, and pixel bombs", async () => {
    await expect(validateAndBuildCardImage(Buffer.from("ffd8ffe000104a464946", "hex"))).rejects.toBeInstanceOf(InvalidCardImageError);
    await expect(validateAndBuildCardImage(Buffer.from("89504e470d0a1a0a0000000d49484452", "hex"))).rejects.toBeInstanceOf(InvalidCardImageError);
    await expect(validateAndBuildCardImage(Buffer.alloc(5 * 1024 * 1024 + 1, 0))).rejects.toBeInstanceOf(InvalidCardImageError);

    const bomb = await sharp({
      create: { width: 3001, height: 3000, channels: 3, background: { r: 0, g: 0, b: 0 } },
    }).png({ compressionLevel: 9 }).toBuffer();
    expect(3001 * 3000).toBeGreaterThan(MAX_CARD_IMAGE_PIXELS);
    await expect(validateAndBuildCardImage(bomb)).rejects.toBeInstanceOf(InvalidCardImageError);
  });

  it("decodes only canonical padded base64 and bounds the decoded PNG", async () => {
    const original = await sharp({
      create: { width: 2, height: 2, channels: 4, background: { r: 1, g: 2, b: 3, alpha: 1 } },
    }).png().toBuffer();
    const encoded = original.toString("base64");
    expect(decodePngBase64(encoded).equals(original)).toBe(true);
    expect(() => decodePngBase64("not-base64!")).toThrow(InvalidCardImageError);
    expect(() => decodePngBase64(encoded.slice(0, -1))).toThrow(InvalidCardImageError);
  });
});
