import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  ImageOff,
  LoaderCircle,
  RotateCcw,
  Trash2,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type MouseEvent,
} from "react";
import { Link } from "wouter";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type {
  CollectedCardItem,
  CollectedCardList,
} from "../../../../shared/userCards";
import { PRAYER_LIFF_URL } from "../../../../shared/line";
import {
  fetchMyCardImage,
  LineCardAccountError,
  listMyCards,
  removeMyCard,
} from "../line/cardAccount";
import type { PrayerCardDownloadData } from "./cardDownload";
import { isBirthdayTemplateId, isDeceasedTemplateId } from "./cardDownload";
import { isRepentanceTemplateId } from "./repentanceTemplates";
import { ComposedPrayerCardImage } from "./ComposedPrayerCardImage";
import "./myCards.css";

const myCardsLiffUrl = `${PRAYER_LIFF_URL}/my-cards`;

export type MyCardsAccountClient = {
  listMyCards: (page?: number) => Promise<CollectedCardList>;
  fetchMyCardImage: (id: string, preview?: boolean) => Promise<Blob>;
  removeMyCard: (id: string) => Promise<{ removed: true }>;
};

export type MyCardsPageProps = {
  /** Test seams may provide a deterministic account client; production uses the real LINE bridge. */
  account?: MyCardsAccountClient;
};

type AsyncStatus = "loading" | "ready" | "error";
type AccountErrorCode = "AUTH" | "UNAVAILABLE" | "REQUEST";
type ThumbnailMap = Record<string, string>;

const productionAccount: MyCardsAccountClient = {
  listMyCards,
  fetchMyCardImage,
  removeMyCard,
};

function errorCode(error: unknown): AccountErrorCode {
  if (error instanceof LineCardAccountError) {
    const code = (error as { code?: unknown }).code;
    if (code === "AUTH" || code === "UNAVAILABLE" || code === "REQUEST")
      return code;
  }
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (code === "AUTH" || code === "UNAVAILABLE" || code === "REQUEST")
      return code;
  }
  return "REQUEST";
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-TW", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    timeZone: "Asia/Taipei",
  }).format(date);
}

function isExpired(item: CollectedCardItem, now = Date.now()) {
  const expiresAt = Date.parse(item.expiresAt);
  return Number.isFinite(expiresAt) && expiresAt <= now;
}

/**
 * Stored cards intentionally carry no applicantName and no regenerated recipe text. The saved PNG
 * is authoritative; these empty fields prevent the composed component from inventing a new image.
 */
export function toStoredPrayerCardData(
  item: CollectedCardItem
): PrayerCardDownloadData {
  const saved = item.cardData;
  const templateData =
    saved.cardId === "birthday" &&
    isBirthdayTemplateId(saved.birthdayTemplateId)
      ? { birthdayTemplateId: saved.birthdayTemplateId }
      : saved.cardId === "deceased" &&
          isDeceasedTemplateId(saved.deceasedTemplateId)
        ? { deceasedTemplateId: saved.deceasedTemplateId }
        : saved.cardId === "repentance" &&
            isRepentanceTemplateId(saved.repentanceTemplateId)
          ? { repentanceTemplateId: saved.repentanceTemplateId }
          : {};

  return {
    applicationNo: saved.applicationNo,
    applicationDate: saved.applicationDate,
    applicationLunarDate: saved.applicationLunarDate,
    applicationLunarMonth: saved.applicationLunarMonth,
    cardId: saved.cardId,
    cardTitle: saved.cardTitle,
    prayerContent: "",
    recipientName: saved.recipientName,
    practiceTexts: [],
    dedicationText: "",
    ...templateData,
  };
}

function LoadingState({ label = "正在載入我的卡片…" }: { label?: string }) {
  return (
    <section className="my-cards-state" role="status" aria-live="polite">
      <LoaderCircle className="my-cards-spinner" size={28} aria-hidden="true" />
      <p>{label}</p>
    </section>
  );
}

function AccountErrorState({
  code,
  onRetry,
}: {
  code: AccountErrorCode;
  onRetry: () => void;
}) {
  if (code === "AUTH") {
    return (
      <section
        className="my-cards-state my-cards-auth-state"
        aria-labelledby="my-cards-auth-title"
      >
        <span className="my-cards-state-icon" aria-hidden="true">
          <ExternalLink size={25} />
        </span>
        <h2 id="my-cards-auth-title">請從 LINE 官方帳號開啟</h2>
        <p>請從LINE官方帳號開啟，以同一LINE帳號查看收藏。</p>
        <a
          className="primary-button my-cards-state-action"
          href={myCardsLiffUrl}
        >
          從 LINE 開啟我的卡片 <ExternalLink size={18} aria-hidden="true" />
        </a>
        <p className="my-cards-secondary-copy">
          普通瀏覽器可以申請祈福卡；LINE 帳號收藏只在官方 LINE 頁面提供。
        </p>
      </section>
    );
  }

  return (
    <section
      className="my-cards-state my-cards-error-state"
      aria-labelledby="my-cards-error-title"
    >
      <span className="my-cards-state-icon" aria-hidden="true">
        <RotateCcw size={25} />
      </span>
      <h2 id="my-cards-error-title">目前無法載入我的卡片</h2>
      <p>
        {code === "UNAVAILABLE"
          ? "LINE 收藏服務暫時無法使用，請稍後再試。"
          : "讀取收藏時發生問題，請重新載入。"}
      </p>
      <button
        className="secondary-button my-cards-state-action"
        type="button"
        onClick={onRetry}
      >
        <RotateCcw size={18} aria-hidden="true" />
        重新載入
      </button>
    </section>
  );
}

function EmptyState() {
  return (
    <section
      className="my-cards-state my-cards-empty-state"
      aria-labelledby="my-cards-empty-title"
    >
      <span className="my-cards-state-icon" aria-hidden="true">
        <ImageOff size={25} />
      </span>
      <h2 id="my-cards-empty-title">目前還沒有收藏的卡片</h2>
      <p>完成祈福卡申請後，可以在受理結果頁加入「我的卡片」。</p>
      <Link className="primary-button my-cards-state-action" href="/portal">
        申請祈福卡 <ChevronRight size={18} aria-hidden="true" />
      </Link>
    </section>
  );
}

function CardThumbnail({
  item,
  url,
}: {
  item: CollectedCardItem;
  url?: string;
}) {
  return url ? (
    <img
      className="my-card-thumbnail"
      src={url}
      alt={`${item.cardData.cardTitle}，${item.cardData.recipientName}`}
    />
  ) : (
    <span className="my-card-thumbnail-placeholder" aria-hidden="true">
      <ImageOff size={24} />
    </span>
  );
}

function CardTile({
  item,
  thumbnailUrl,
  onOpen,
}: {
  item: CollectedCardItem;
  thumbnailUrl?: string;
  onOpen: (item: CollectedCardItem) => void;
}) {
  const expired = isExpired(item);
  return (
    <button
      className={`my-card-tile${expired ? " is-expired" : ""}`}
      type="button"
      disabled={expired}
      onClick={() => onOpen(item)}
      aria-label={
        expired
          ? `${item.cardData.cardTitle}，已到期，無法開啟`
          : `開啟${item.cardData.cardTitle}，${item.cardData.recipientName}`
      }
    >
      <span className="my-card-tile-image">
        <CardThumbnail item={item} url={thumbnailUrl} />
      </span>
      <span className="my-card-tile-copy">
        <span className="my-card-tile-title">{item.cardData.cardTitle}</span>
        <span className="my-card-tile-name">{item.cardData.recipientName}</span>
        <span className="my-card-tile-date">
          <Clock3 size={16} aria-hidden="true" />
          {expired
            ? "已到期，無法開啟"
            : `有效至 ${formatDate(item.expiresAt)}`}
        </span>
      </span>
      {!expired && (
        <ChevronRight
          className="my-card-tile-arrow"
          size={23}
          aria-hidden="true"
        />
      )}
    </button>
  );
}

function RemoveDialog({
  item,
  open,
  pending,
  error,
  onOpenChange,
  onConfirm,
}: {
  item: CollectedCardItem;
  open: boolean;
  pending: boolean;
  error: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={nextOpen => {
        if (!pending) onOpenChange(nextOpen);
      }}
    >
      <AlertDialogContent className="my-cards-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>移除這張收藏？</AlertDialogTitle>
          <AlertDialogDescription>
            {item.cardData.cardTitle}｜{item.cardData.recipientName}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <p className="my-cards-dialog-warning">
          只移除我的收藏，不會撤回祈福卡申請或好友已儲存的圖片
        </p>
        {error && (
          <p className="form-error my-cards-dialog-error" role="alert">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>保留收藏</AlertDialogCancel>
          <AlertDialogAction
            type="button"
            disabled={pending}
            onClick={onConfirm}
          >
            {pending ? (
              <>
                <LoaderCircle
                  className="my-cards-spinner"
                  size={18}
                  aria-hidden="true"
                />
                移除中…
              </>
            ) : (
              <>
                <Trash2 size={18} aria-hidden="true" />
                確認移除
              </>
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export default function MyCardsPage({
  account: accountProp,
}: MyCardsPageProps) {
  const account = useMemo(
    () => accountProp ?? productionAccount,
    [accountProp]
  );
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [listState, setListState] = useState<{
    status: AsyncStatus;
    data: CollectedCardList | null;
    code?: AccountErrorCode;
  }>({ status: "loading", data: null });
  const [thumbnailUrls, setThumbnailUrls] = useState<ThumbnailMap>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<Blob | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<AsyncStatus>("ready");
  const [selectedErrorCode, setSelectedErrorCode] =
    useState<AccountErrorCode | null>(null);
  const [selectedRetryKey, setSelectedRetryKey] = useState(0);
  const [removeDialogOpen, setRemoveDialogOpen] = useState(false);
  const [removePending, setRemovePending] = useState(false);
  const [removeError, setRemoveError] = useState("");

  const items = useMemo(() => listState.data?.items ?? [], [listState.data]);
  const selectedItem = selectedId
    ? (items.find(item => item.id === selectedId) ?? null)
    : null;
  const storedCardData = useMemo(
    () => (selectedItem ? toStoredPrayerCardData(selectedItem) : null),
    [selectedItem]
  );
  const totalPages = listState.data
    ? Math.max(
        1,
        Math.ceil(listState.data.total / Math.max(1, listState.data.pageSize))
      )
    : 1;

  useEffect(() => {
    if (listState.status === "ready" && page > totalPages) {
      setPage(totalPages);
    }
  }, [listState.status, page, totalPages]);

  useEffect(() => {
    let active = true;
    setListState({ status: "loading", data: null });
    setSelectedId(null);
    setSelectedImage(null);
    setRemoveDialogOpen(false);

    account
      .listMyCards(page)
      .then(data => {
        if (active) setListState({ status: "ready", data });
      })
      .catch((error: unknown) => {
        if (active)
          setListState({ status: "error", data: null, code: errorCode(error) });
      });

    return () => {
      active = false;
    };
  }, [account, page, reloadKey]);

  useEffect(() => {
    let active = true;
    const ownedUrls = new Set<string>();
    const previewItems = selectedId ? [] : items;
    setThumbnailUrls({});

    for (const item of previewItems) {
      account
        .fetchMyCardImage(item.id, true)
        .then(blob => {
          if (!active) return;
          const url = URL.createObjectURL(blob);
          ownedUrls.add(url);
          setThumbnailUrls(current => ({ ...current, [item.id]: url }));
        })
        .catch(() => {
          // A missing thumbnail does not expose private metadata or block the gallery tile.
        });
    }

    return () => {
      active = false;
      ownedUrls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [account, items, selectedId]);

  useEffect(() => {
    if (!selectedId || !selectedItem) return;
    let active = true;
    setSelectedImage(null);
    setSelectedStatus("loading");
    setSelectedErrorCode(null);

    account
      .fetchMyCardImage(selectedId, false)
      .then(blob => {
        if (!active) return;
        setSelectedImage(blob);
        setSelectedStatus("ready");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setSelectedStatus("error");
        setSelectedErrorCode(errorCode(error));
      });

    return () => {
      active = false;
    };
  }, [account, selectedId, selectedItem, selectedRetryKey]);

  const openItem = useCallback((item: CollectedCardItem) => {
    if (isExpired(item)) return;
    setRemoveError("");
    setSelectedImage(null);
    setSelectedErrorCode(null);
    setSelectedStatus("loading");
    setSelectedId(item.id);
  }, []);

  const backToList = useCallback(() => {
    setSelectedId(null);
    setSelectedImage(null);
    setSelectedErrorCode(null);
    setSelectedStatus("ready");
    setRemoveDialogOpen(false);
    setRemoveError("");
  }, []);

  const confirmRemove = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      if (!selectedItem || removePending) return;
      setRemovePending(true);
      setRemoveError("");
      account
        .removeMyCard(selectedItem.id)
        .then(() => {
          setRemovePending(false);
          setRemoveDialogOpen(false);
          backToList();
          setReloadKey(value => value + 1);
        })
        .catch((error: unknown) => {
          setRemovePending(false);
          const code = errorCode(error);
          setRemoveError(
            code === "AUTH"
              ? "登入狀態已失效，請從 LINE 官方帳號重新開啟。"
              : "目前無法移除收藏，請稍後再試。"
          );
        });
    },
    [account, backToList, removePending, selectedItem]
  );

  const retryList = useCallback(() => setReloadKey(value => value + 1), []);
  const retrySelectedImage = useCallback(
    () => setSelectedRetryKey(value => value + 1),
    []
  );

  if (selectedItem && storedCardData) {
    return (
      <div className="page-stack my-cards-page my-cards-detail-page">
        <button
          className="back-link back-button"
          type="button"
          onClick={backToList}
        >
          <ArrowLeft size={18} aria-hidden="true" />
          返回我的卡片
        </button>
        <header className="my-cards-heading my-cards-detail-heading">
          <div>
            <span className="eyebrow">MY SAVED CARD</span>
            <h1>{selectedItem.cardData.cardTitle}</h1>
            <p>{selectedItem.cardData.recipientName}</p>
          </div>
          <button
            className="secondary-button my-card-remove-button"
            type="button"
            onClick={() => {
              setRemoveError("");
              setRemoveDialogOpen(true);
            }}
            disabled={removePending}
          >
            <Trash2 size={18} aria-hidden="true" />
            移除收藏
          </button>
        </header>
        <div className="my-card-expiry-note">
          <Clock3 size={17} aria-hidden="true" />
          收藏有效期為加入日起 3 個日曆月，至{" "}
          {formatDate(selectedItem.expiresAt)}；到期後無法開啟。
        </div>
        {selectedStatus === "loading" && (
          <LoadingState label="正在載入已收藏的完整圖片…" />
        )}
        {selectedStatus === "error" && (
          <AccountErrorState
            code={selectedErrorCode ?? "REQUEST"}
            onRetry={retrySelectedImage}
          />
        )}
        {selectedStatus === "ready" && selectedImage && (
          <div className="application-success my-cards-selected-image">
            <ComposedPrayerCardImage
              cardData={storedCardData}
              storedImage={selectedImage}
              collectionId={selectedItem.id}
              hideCollection
            />
          </div>
        )}
        <RemoveDialog
          item={selectedItem}
          open={removeDialogOpen}
          pending={removePending}
          error={removeError}
          onOpenChange={open => {
            setRemoveDialogOpen(open);
            if (!open) setRemoveError("");
          }}
          onConfirm={confirmRemove}
        />
      </div>
    );
  }

  return (
    <div className="page-stack my-cards-page">
      <header className="my-cards-heading">
        <div>
          <span className="eyebrow">PRIVATE LINE LIBRARY</span>
          <h1>我的卡片</h1>
          <p>只顯示目前 LINE 帳號收藏的祈福卡，不會讀取其他人的卡片。</p>
        </div>
      </header>
      <div className="my-card-library-note">
        <Clock3 size={18} aria-hidden="true" />
        <p>
          收藏自加入日起有效 3
          個日曆月；到期後無法存取。服務會在帳號操作時清理到期收藏，不保證無人操作時立即完成實體清理。
        </p>
      </div>

      {listState.status === "loading" && <LoadingState />}
      {listState.status === "error" && (
        <AccountErrorState
          code={listState.code ?? "REQUEST"}
          onRetry={retryList}
        />
      )}
      {listState.status === "ready" && items.length === 0 && <EmptyState />}
      {listState.status === "ready" && items.length > 0 && (
        <>
          <div className="my-card-list" aria-label="我的收藏卡片列表">
            {items.map(item => (
              <CardTile
                key={item.id}
                item={item}
                thumbnailUrl={thumbnailUrls[item.id]}
                onOpen={openItem}
              />
            ))}
          </div>
          {totalPages > 1 && (
            <nav className="my-card-pagination" aria-label="我的卡片分頁">
              <button
                className="secondary-button"
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(value => Math.max(1, value - 1))}
              >
                <ChevronLeft size={19} aria-hidden="true" />
                上一頁
              </button>
              <span>
                第 {listState.data?.page ?? page} / {totalPages} 頁
              </span>
              <button
                className="secondary-button"
                type="button"
                disabled={page >= totalPages}
                onClick={() =>
                  setPage(value => Math.min(totalPages, value + 1))
                }
              >
                下一頁
                <ChevronRight size={19} aria-hidden="true" />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
