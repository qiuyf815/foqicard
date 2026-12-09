import { PDFDocument } from "pdf-lib";

const POINTS_PER_INCH = 72;
const MILLIMETERS_PER_INCH = 25.4;
const A5_LANDSCAPE_WIDTH_MM = 210;
const A5_LANDSCAPE_HEIGHT_MM = 148;
const SAFE_MARGIN_MM = 5;
const MOBILE_USER_AGENT = /Android|iPhone|iPad|iPod|Line/i;
const LINE_USER_AGENT = /Line/i;

const millimetersToPoints = (millimeters: number) =>
  (millimeters / MILLIMETERS_PER_INCH) * POINTS_PER_INCH;

const isAbortError = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "name" in error &&
  (error as { name?: unknown }).name === "AbortError";

const manualMessage = (reason: string) =>
  `${reason}請改用瀏覽器的下載或另存功能；檔案不會上傳。`;

export async function createPrayerCardPdf(png: Blob): Promise<Blob> {
  try {
    const pdf = await PDFDocument.create();
    const image = await pdf.embedPng(await png.arrayBuffer());
    const pageWidth = millimetersToPoints(A5_LANDSCAPE_WIDTH_MM);
    const pageHeight = millimetersToPoints(A5_LANDSCAPE_HEIGHT_MM);
    const margin = millimetersToPoints(SAFE_MARGIN_MM);
    const contentWidth = pageWidth - margin * 2;
    const contentHeight = pageHeight - margin * 2;
    const scale = Math.min(
      contentWidth / image.width,
      contentHeight / image.height
    );
    const width = image.width * scale;
    const height = image.height * scale;

    const page = pdf.addPage([pageWidth, pageHeight]);
    page.drawImage(image, {
      x: (pageWidth - width) / 2,
      y: (pageHeight - height) / 2,
      width,
      height,
    });

    const bytes = await pdf.save();
    const buffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buffer).set(bytes);
    return new Blob([buffer], { type: "application/pdf" });
  } catch (error) {
    throw new Error("無法從提供的 PNG 建立 PDF。", { cause: error });
  }
}

export function isLineWebView(userAgent: string): boolean {
  return LINE_USER_AGENT.test(userAgent);
}

type CardFileDeliveryInput = {
  blob: Blob;
  url: string;
  filename: string;
};

type CardFileDeliveryResult = {
  status: "shared" | "cancelled" | "download-requested" | "manual";
  message: string;
};

export async function deliverCardFile({
  blob,
  url,
  filename,
}: CardFileDeliveryInput): Promise<CardFileDeliveryResult> {
  const currentNavigator =
    typeof globalThis.navigator === "undefined"
      ? undefined
      : globalThis.navigator;
  const userAgent = currentNavigator?.userAgent ?? "";

  if (MOBILE_USER_AGENT.test(userAgent)) {
    const canShareFiles =
      typeof File !== "undefined" &&
      typeof currentNavigator?.canShare === "function" &&
      typeof currentNavigator.share === "function";

    if (!canShareFiles) {
      return {
        status: "manual",
        message: manualMessage(
          isLineWebView(userAgent)
            ? "LINE 內建瀏覽器不支援檔案分享。"
            : "此手機瀏覽器不支援直接分享檔案。"
        ),
      };
    }

    let file: File;
    try {
      file = new File([blob], filename, {
        type: blob.type || "application/octet-stream",
      });
      if (!currentNavigator.canShare({ files: [file] })) {
        return {
          status: "manual",
          message: manualMessage(
            isLineWebView(userAgent)
              ? "LINE 內建瀏覽器不支援檔案分享。"
              : "此手機瀏覽器不支援直接分享檔案。"
          ),
        };
      }
    } catch (error) {
      return {
        status: "manual",
        message: manualMessage(
          `無法準備檔案分享（${error instanceof Error ? error.message : "瀏覽器不支援"}）。`
        ),
      };
    }

    try {
      await currentNavigator.share({ files: [file] });
      return { status: "shared", message: "已開啟檔案分享。" };
    } catch (error) {
      if (isAbortError(error)) {
        return { status: "cancelled", message: "已取消檔案分享。" };
      }
      return {
        status: "manual",
        message: manualMessage(
          `直接分享失敗（${error instanceof Error ? error.message : "瀏覽器拒絕分享"}）。`
        ),
      };
    }
  }

  if (typeof document === "undefined" || !document.body) {
    return {
      status: "manual",
      message: manualMessage("目前環境沒有可用的瀏覽器下載功能。"),
    };
  }

  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } catch (error) {
    return {
      status: "manual",
      message: manualMessage(
        `瀏覽器未能提出下載要求（${error instanceof Error ? error.message : "未知錯誤"}）。`
      ),
    };
  } finally {
    anchor.remove();
  }

  return {
    status: "download-requested",
    message: "已提出下載要求；是否已儲存請以瀏覽器狀態為準。",
  };
}
