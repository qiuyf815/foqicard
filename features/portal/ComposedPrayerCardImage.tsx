import { useEffect, useRef, useState } from "react";
import {
  Info,
  RotateCcw,
  BookmarkPlus,
  Share2,
} from "lucide-react";
import { Link } from "wouter";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import {
  collectMyCard,
  createCardUploadInput,
  shareCompleteCard,
  revokeCardShare,
  LineCardRevocationError,
} from "../line/cardAccount";
import {
  renderPrayerCardImage,
  type PrayerCardDownloadData,
} from "./cardDownload";
import { CardFileActions } from "./CardFileActions";
import "./composedCardImage.css";
import "./cardAccountActions.css";

type ComposedImage = { url: string; blob: Blob; loaded: boolean };
type Action = "collect" | "share";
const productionActions = {
  collect: collectMyCard,
  share: shareCompleteCard,
  revoke: revokeCardShare,
};

type Props = {
  cardData: PrayerCardDownloadData;
  storedImage?: Blob;
  collectionId?: string;
  hideCollection?: boolean;
  accountActions?: typeof productionActions;
};

export function ComposedPrayerCardImage({
  cardData,
  storedImage,
  collectionId,
  hideCollection = false,
  accountActions = productionActions,
}: Props) {
  const [image, setImage] = useState<ComposedImage | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [savedId, setSavedId] = useState<string | null>(collectionId ?? null);
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [pendingShareId, setPendingShareId] = useState<string | null>(null);
  const actionPending = useRef(false);
  const activeUrl = useRef<string | null>(null);
  const actionEpoch = useRef(0);

  useEffect(() => {
    let active = true;
    let ownedUrl: string | undefined;
    activeUrl.current = null;
    actionEpoch.current += 1;
    actionPending.current = false;
    setPendingShareId(null);
    setImage(null);
    setError("");
    setSavedId(collectionId ?? null);
    setAction(null);
    setBusy(false);
    setMessage("");
    setActionError("");

    (storedImage
      ? Promise.resolve(storedImage)
      : renderPrayerCardImage(cardData)
    )
      .then(blob => {
        if (!active) return;
        ownedUrl = URL.createObjectURL(blob);
        activeUrl.current = ownedUrl;
        setImage({ url: ownedUrl, blob, loaded: false });
      })
      .catch(() => {
        if (active)
          setError("目前無法產生完整圖片，請點選「重新產生圖片」再試一次。");
      });

    return () => {
      active = false;
      actionEpoch.current += 1;
      if (activeUrl.current === ownedUrl) activeUrl.current = null;
      if (ownedUrl) URL.revokeObjectURL(ownedUrl);
    };
  }, [cardData, storedImage, collectionId, attempt]);

  const ready = image?.loaded === true && !error;
  const templateId =
    cardData.birthdayTemplateId ??
    cardData.deceasedTemplateId ??
    cardData.repentanceTemplateId ??
    cardData.cardId;

  async function confirmAction() {
    if (
      !ready ||
      !image ||
      !action ||
      actionPending.current ||
      pendingShareId ||
      cardData.isSimulation
    )
      return;
    actionPending.current = true;
    const operation = action;
    const epoch = ++actionEpoch.current;
    const isActive = () => actionEpoch.current === epoch;
    setBusy(true);
    setMessage("");
    setActionError("");
    try {
      if (operation === "collect") {
        const input = await createCardUploadInput(cardData, image.blob);
        if (!isActive()) return;
        const result = await accountActions.collect(input);
        if (isActive()) {
          setSavedId(result.id);
          setMessage(
            result.alreadyCollected
              ? "這張卡片已在您的「我的卡片」中，不會重複收藏。"
              : "已加入「我的卡片」，同一個 LINE 帳號可再次查看與下載。"
          );
        }
      } else {
        const input = savedId
          ? {
              source: "collection" as const,
              id: savedId,
              consent: true as const,
            }
          : {
              source: "upload" as const,
              ...(await createCardUploadInput(cardData, image.blob)),
            };
        if (!isActive()) return;
        const result = await accountActions.share(input, isActive);
        if (isActive())
          setMessage(
            result.status === "success"
              ? "已分享完整祈福卡給您選擇的好友。"
              : "您已取消分享，本次分享連結已撤銷。"
          );
      }
      if (isActive()) setAction(null);
    } catch (failure) {
      if (isActive()) {
        if (failure instanceof LineCardRevocationError)
          setPendingShareId(failure.shareId);
        setActionError(
          failure instanceof Error
            ? failure.message
            : "目前無法完成，請稍後再試一次。"
        );
      }
    } finally {
      if (isActive()) {
        actionPending.current = false;
        setBusy(false);
      }
    }
  }

  async function retryRevocation() {
    if (!pendingShareId || actionPending.current) return;
    actionPending.current = true;
    const epoch = ++actionEpoch.current;
    setBusy(true);
    try {
      const result = await accountActions.revoke(pendingShareId);
      if (!result.revoked)
        throw new Error("未能確認分享連結已撤銷，請稍後重試。");
      if (actionEpoch.current === epoch) {
        setPendingShareId(null);
        setActionError("");
        setAction(null);
        setMessage(
          "本次分享連結已撤銷，已收藏的卡片不受影響；不會撤回好友先前已收到的圖片。"
        );
      }
    } catch (failure) {
      if (actionEpoch.current === epoch)
        setActionError(
          failure instanceof Error
            ? failure.message
            : "未能確認撤銷，請稍後重試。"
        );
    } finally {
      if (actionEpoch.current === epoch) {
        actionPending.current = false;
        setBusy(false);
      }
    }
  }

  return (
    <div className="composed-card-block">
      <section
        className="composed-card-preview"
        data-card-id={cardData.cardId}
        data-template-id={templateId}
        aria-label={`${cardData.cardTitle}完整圖片，祈福對象：${cardData.recipientName}`}
        aria-busy={!ready && !error}
      >
        {image && !error && (
          <img
            src={image.url}
            alt={`${cardData.cardTitle}，祈福對象：${cardData.recipientName}${cardData.cardId === "birthday" ? `，農曆${cardData.applicationLunarMonth}月份壽星` : ""}`}
            hidden={!image.loaded}
            onLoad={() => {
              if (activeUrl.current === image.url)
                setImage(current =>
                  current?.url === image.url
                    ? { ...current, loaded: true }
                    : current
                );
            }}
            onError={() => {
              if (activeUrl.current === image.url)
                setError("完整圖片載入失敗，請點選「重新產生圖片」再試一次。");
            }}
          />
        )}
        {!ready && !error && (
          <div className="composed-card-state" role="status">
            <p>正在產生完整祈福卡圖片，請稍候…</p>
          </div>
        )}
        {error && (
          <div className="composed-card-state">
            <p className="form-error" role="alert">
              {error}
            </p>
            <button
              className="secondary-button"
              type="button"
              onClick={() => setAttempt(value => value + 1)}
            >
              <RotateCcw size={18} />
              重新產生圖片
            </button>
          </div>
        )}
      </section>

      {ready && (
        <aside className="composed-card-save-hint">
          <Info size={21} aria-hidden="true" />
          <div>
            <strong>長按圖片即可儲存</strong>
            <p>
              長按後請選擇「儲存圖片」或「加入照片」。選項依手機與 LINE
              支援；若沒有儲存選項，請使用下方下載按鈕，或在手機瀏覽器開啟。
            </p>
          </div>
        </aside>
      )}

      <CardFileActions
        cardData={cardData}
        blob={ready && image ? image.blob : undefined}
        imageUrl={ready && image ? image.url : undefined}
      />

      <div className="card-account-actions">
        {!hideCollection && (
          <button
            className="primary-button"
            type="button"
            disabled={
              !ready ||
              busy ||
              Boolean(savedId) ||
              Boolean(pendingShareId) ||
              cardData.isSimulation
            }
            onClick={() => {
              setActionError("");
              setAction("collect");
            }}
          >
            <BookmarkPlus size={20} />
            {savedId ? "已加入我的卡片" : "加入我的卡片"}
          </button>
        )}
        <button
          className="secondary-button"
          type="button"
          disabled={
            !ready || busy || Boolean(pendingShareId) || cardData.isSimulation
          }
          onClick={() => {
            setActionError("");
            setAction("share");
          }}
        >
          <Share2 size={20} />
          分享給好友
        </button>
      </div>
      <p className="card-account-caption">
        收藏與好友分享需從 LINE
        內開啟。收藏保留完整姓名、月份及同一款圖片，不會重新送件或抽選。
      </p>
      {cardData.isSimulation && (
        <p className="card-account-caption">
          這是模擬回條，不加入正式收藏或分享。
        </p>
      )}
      {message && (
        <p className="card-account-message" role="status">
          {message}
        </p>
      )}
      {savedId && (
        <Link className="card-library-link" href="/portal/my-cards">
          查看我的卡片
        </Link>
      )}
      {pendingShareId && action === null && (
        <div className="card-account-revocation">
          <p role="alert">
            本次分享連結的撤銷尚未確認；連結最多有效 24
            小時，過期停止取圖，資料於後續帳號操作清理。{actionError}
          </p>
          <button
            className="secondary-button"
            type="button"
            disabled={busy}
            onClick={retryRevocation}
          >
            重新撤銷分享連結
          </button>
        </div>
      )}

      <Dialog
        open={action !== null}
        onOpenChange={open => {
          if (!open && !busy) {
            setAction(null);
            setActionError("");
          }
        }}
      >
        <DialogContent
          className="card-account-dialog"
          onEscapeKeyDown={event => {
            if (busy) event.preventDefault();
          }}
          onInteractOutside={event => {
            if (busy) event.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {action === "collect" ? "加入我的卡片" : "分享完整祈福卡"}
            </DialogTitle>
            <DialogDescription>
              {cardData.cardTitle}・{cardData.recipientName}
            </DialogDescription>
          </DialogHeader>
          {action === "collect" ? (
            <div className="card-account-consent">
              <p>
                確認後會將這張完整 PNG 與卡面資料，連結到經伺服器驗證的 LINE
                帳號識別碼。僅您以同一帳號可查看，不讀取 LINE 暱稱、電話、Email
                或好友名單。
              </p>
              <p>
                收藏自加入日起有效 3
                個月，過期停止存取，並於帳號操作時清理過期資料。您可自行移除收藏；不會刪除原祈福卡申請。
              </p>
            </div>
          ) : (
            <div className="card-account-consent">
              <p>
                好友會看見卡上的姓名（生日卡含農曆月份），並能保存或再轉傳。點「選擇好友並分享」後，請在
                LINE 中自行選擇收件者並確認。
              </p>
              <p>
                本次圖片分享連結最多有效 24
                小時；連結到期或撤銷，不會撤回好友已收到的圖片。分享未收藏的卡片只會建立臨時副本，不會強制加入我的卡片。
              </p>
            </div>
          )}
          {actionError && (
            <p className="card-account-error" role="alert">
              {actionError}
            </p>
          )}
          <DialogFooter>
            <button
              className="secondary-button"
              type="button"
              disabled={busy}
              onClick={() => {
                setAction(null);
                setActionError("");
              }}
            >
              {pendingShareId ? "關閉" : "取消"}
            </button>
            {pendingShareId ? (
              <button
                className="primary-button"
                type="button"
                disabled={busy}
                onClick={retryRevocation}
              >
                {busy ? "正在撤銷…" : "重新撤銷分享連結"}
              </button>
            ) : (
              <button
                className="primary-button"
                type="button"
                disabled={busy}
                onClick={confirmAction}
              >
                {busy
                  ? "正在處理，請稍候…"
                  : action === "collect"
                    ? "同意並加入收藏"
                    : "選擇好友並分享"}
              </button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
