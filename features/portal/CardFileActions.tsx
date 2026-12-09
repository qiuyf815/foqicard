import { useEffect, useRef, useState } from "react";
import { Download, FileDown, Printer, RotateCcw } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import {
  getPrayerCardImageFilename,
  type PrayerCardDownloadData,
} from "./cardDownload";
import {
  createPrayerCardPdf,
  deliverCardFile,
  isLineWebView,
} from "./cardFileExport";
import "./cardFileActions.css";

const productionFileActions = {
  createPdf: createPrayerCardPdf,
  deliver: deliverCardFile,
};
type Format = "png" | "pdf";
type Props = {
  cardData: PrayerCardDownloadData;
  blob?: Blob;
  imageUrl?: string;
  fileActions?: typeof productionFileActions;
};
type PreparedPdf = { source: Blob; blob: Blob; url: string };

export function CardFileActions({
  cardData,
  blob,
  imageUrl,
  fileActions = productionFileActions,
}: Props) {
  const [pdf, setPdf] = useState<PreparedPdf | null>(null);
  const [pdfError, setPdfError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [format, setFormat] = useState<Format | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const epoch = useRef(0);
  const embedded = isLineWebView(navigator.userAgent);
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const pngFilename = getPrayerCardImageFilename(cardData);
  const pdfFilename = pngFilename.replace(/\.png$/i, ".pdf");
  const pdfReady = Boolean(pdf && pdf.source === blob);

  useEffect(() => {
    let active = true;
    let ownedUrl: string | undefined;
    epoch.current += 1;
    pending.current = false;
    setPdf(null);
    setPdfError("");
    setFormat(null);
    setMessage("");
    setBusy(false);
    if (blob) {
      fileActions
        .createPdf(blob)
        .then(result => {
          if (!active) return;
          ownedUrl = URL.createObjectURL(result);
          setPdf({ source: blob, blob: result, url: ownedUrl });
        })
        .catch(() => {
          if (active)
            setPdfError(
              "PDF 產生失敗，圖片仍可儲存，請點「重新產生 PDF」重試。"
            );
        });
    }
    return () => {
      active = false;
      epoch.current += 1;
      if (ownedUrl) URL.revokeObjectURL(ownedUrl);
    };
  }, [blob, fileActions, attempt]);

  async function saveFile(nextFormat: Format) {
    if (pending.current || !blob || !imageUrl) return;
    const selected =
      nextFormat === "png"
        ? { blob, url: imageUrl, filename: pngFilename }
        : pdf?.source === blob
          ? { blob: pdf.blob, url: pdf.url, filename: pdfFilename }
          : null;
    if (!selected) return;
    const operation = epoch.current;
    pending.current = true;
    setBusy(true);
    setFormat(nextFormat);
    setMessage("正在開啟儲存選項…");
    try {
      // The file is already prepared. Do not await generation/network before invoking native share.
      const result = await fileActions.deliver(selected);
      if (operation === epoch.current) setMessage(result.message);
    } catch {
      if (operation === epoch.current)
        setMessage(
          "這個瀏覽器未能開啟儲存選項，請使用下方備援方式，或稍後重試。"
        );
    } finally {
      if (operation === epoch.current) {
        pending.current = false;
        setBusy(false);
      }
    }
  }

  return (
    <>
      <div className="card-download-actions" data-card-file-actions>
        <button
          className="primary-button"
          type="button"
          disabled={!blob || !imageUrl || busy}
          onClick={() => void saveFile("png")}
        >
          <Download size={20} />
          下載祈福卡圖片
        </button>
        <button
          className="secondary-button"
          type="button"
          disabled={!pdfReady || busy}
          onClick={() => void saveFile("pdf")}
        >
          <FileDown size={20} />
          {!blob
            ? "下載／列印 PDF"
            : !pdfReady && !pdfError
              ? "正在準備 PDF…"
              : "下載／列印 PDF"}
        </button>
      </div>
      {blob && (
        <p className="card-file-caption">
          PDF
          是完整卡片的單頁檔案。手機支援時會開啟系統儲存／分享選單，請自行選擇「儲存圖片」或「儲存到檔案」；不會自動傳給好友。
        </p>
      )}
      {pdfError && (
        <div className="card-file-feedback" role="alert">
          <p>{pdfError}</p>
          <button
            type="button"
            className="secondary-button"
            onClick={() => setAttempt(value => value + 1)}
          >
            <RotateCcw size={18} />
            重新產生 PDF
          </button>
        </div>
      )}
      <Dialog
        open={format !== null}
        onOpenChange={open => {
          if (!open && !busy) setFormat(null);
        }}
      >
        <DialogContent
          className="card-file-dialog"
          onEscapeKeyDown={event => {
            if (busy) event.preventDefault();
          }}
          onInteractOutside={event => {
            if (busy) event.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {format === "png" ? "儲存完整祈福卡圖片" : "儲存／列印祈福卡 PDF"}
            </DialogTitle>
            <DialogDescription>
              {cardData.cardTitle}
              。檔案只在這個分頁產生，不會因下載額外上傳姓名圖片。
            </DialogDescription>
          </DialogHeader>
          <p className="card-file-feedback" role="status" aria-live="polite">
            {message}
          </p>
          {format === "png" && imageUrl && (
            <>
              <p>
                若未出現儲存選單，請長按下方完整圖片，選擇手機提供的「儲存圖片」或「加入照片」。
              </p>
              <img
                className="card-file-save-image"
                src={imageUrl}
                alt={`${cardData.cardTitle}完整圖片，祈福對象：${cardData.recipientName}`}
              />
            </>
          )}
          {format === "pdf" && pdfReady && pdf && (
            <>
              <p>
                PDF 已產生，含完整姓名與原卡面。您可以下載後用手機的檔案 App
                或電腦開啟列印。
              </p>
              <a
                className="secondary-button"
                href={pdf.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                開啟 PDF 預覽
              </a>
            </>
          )}
          {embedded && (
            <p className="card-file-warning">
              部分 LINE 版本不提供檔案下載或列印。若 PDF
              仍無法開啟，請先長按保存圖片，再使用手機提供的列印功能；也可在電腦瀏覽器下載
              PDF。下載按鈕不代表檔案已存入相簿。
            </p>
          )}
          <DialogFooter>
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() => setFormat(null)}
            >
              關閉
            </button>
            {!embedded && format && (
              <a
                className="primary-button"
                href={format === "pdf" ? pdf?.url : imageUrl}
                download={format === "pdf" ? pdfFilename : pngFilename}
              >
                <Download size={18} />
                直接下載{format === "pdf" ? " PDF" : "圖片"}
              </a>
            )}
            {format && (
              <button
                type="button"
                className="primary-button"
                disabled={busy}
                onClick={() => void saveFile(format)}
              >
                {busy ? "正在處理…" : "重新開啟儲存選項"}
              </button>
            )}
          </DialogFooter>
          {!embedded && !mobile && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => window.print()}
            >
              <Printer size={18} />
              使用電腦瀏覽器列印
            </button>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
