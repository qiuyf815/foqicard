import superjson from "superjson";
import {
  LINE_ID_TOKEN_HEADER,
  PRAYER_SITE_ORIGIN,
} from "../../../../shared/line";
import {
  MAX_CARD_PNG_BYTES,
  collectionCardDataSchema,
  type CardCollectResult,
  type CardShareInput,
  type CardShareTicket,
  type CardUploadInput,
  type CollectedCardList,
} from "../../../../shared/userCards";
import { initializeLiff, readLiffPageContext } from "./liffBootstrap";

export class LineCardAccountError extends Error {
  constructor(
    public code: "AUTH" | "UNAVAILABLE" | "REQUEST",
    message: string
  ) {
    super(message);
    this.name = "LineCardAccountError";
  }
}

export class LineCardRevocationError extends LineCardAccountError {
  constructor(public shareId: string) {
    super(
      "REQUEST",
      "本次分享連結的撤銷尚未確認。連結最多有效 24 小時，過期後停止取圖，資料於後續帳號操作清理。請點選「重新撤銷分享連結」再試一次。"
    );
    this.name = "LineCardRevocationError";
  }
}

export type CardAccountSdk = {
  isLoggedIn(): boolean;
  getIDToken(): string | null;
  isInClient(): boolean;
  isApiAvailable(name: "shareTargetPicker"): boolean;
  shareTargetPicker(
    messages: {
      type: "image";
      originalContentUrl: string;
      previewImageUrl: string;
    }[],
    options: { isMultiple: boolean }
  ): Promise<{ status: string } | void>;
};

async function loadAccountSdk(): Promise<CardAccountSdk> {
  const result = await initializeLiff(readLiffPageContext());
  if (result.status === "skipped") {
    throw new LineCardAccountError(
      "AUTH",
      "請從 LINE 官方帳號的祈福卡按鈕開啟，再使用同一個 LINE 帳號收藏或分享。"
    );
  }
  if (result.status === "failed") {
    throw new LineCardAccountError(
      "UNAVAILABLE",
      "目前 LINE 連線未完成，請關閉後從官方帳號重新開啟。"
    );
  }
  const { default: sdk } = await import("@line/liff");
  return sdk;
}

type Dependencies = {
  getSdk?: () => Promise<CardAccountSdk>;
  fetch?: typeof fetch;
};

export function createCardAccountService(dependencies: Dependencies = {}) {
  const getSdk = dependencies.getSdk ?? loadAccountSdk;
  const requestFetch =
    dependencies.fetch ??
    ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function boundedFetch(url: string, init: RequestInit) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      return await requestFetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async function authHeaders(): Promise<Record<string, string>> {
    const sdk = await getSdk();
    if (!sdk.isLoggedIn())
      throw new LineCardAccountError(
        "AUTH",
        "請關閉此頁並從 LINE 官方帳號重新開啟，以確認您的收藏帳號。"
      );
    const token = sdk.getIDToken();
    if (!token)
      throw new LineCardAccountError(
        "AUTH",
        "目前無法確認 LINE 帳號，請重新開啟祈福卡；LIFF 設定需保留 openid。"
      );
    return { [LINE_ID_TOKEN_HEADER]: token };
  }

  function requestError(status: number): never {
    if (status === 401 || status === 403)
      throw new LineCardAccountError(
        "AUTH",
        "LINE 登入已失效，請關閉此頁並從官方帳號重新開啟。"
      );
    if (status === 409)
      throw new LineCardAccountError(
        "REQUEST",
        "同一申請編號已有不同的收藏圖片，請先到「我的卡片」查看，勿重複覆蓋。"
      );
    if (status === 404)
      throw new LineCardAccountError(
        "REQUEST",
        "找不到這張卡片，可能已過期或已移除，請重新整理我的卡片。"
      );
    if (status === 413 || status === 400)
      throw new LineCardAccountError(
        "REQUEST",
        "卡片資料或圖片不符合格式，請重新產生完整祈福卡再試一次。"
      );
    throw new LineCardAccountError(
      "REQUEST",
      "目前無法完成這個操作，請稍後再試一次。"
    );
  }

  async function rpc<T>(
    method: "list" | "collect" | "remove" | "createShare" | "revokeShare",
    input: unknown
  ): Promise<T> {
    const headers = await authHeaders();
    const payload = superjson.serialize(input);
    const query = method === "list";
    let response: Response;
    try {
      response = await boundedFetch(
        `/api/trpc/myCards.${method}${query ? `?input=${encodeURIComponent(JSON.stringify(payload))}` : ""}`,
        {
          method: query ? "GET" : "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          credentials: "same-origin",
          cache: "no-store",
          ...(query ? {} : { body: JSON.stringify(payload) }),
        }
      );
    } catch {
      throw new LineCardAccountError(
        "UNAVAILABLE",
        "網路連線不穩定，請稍後再試一次。"
      );
    }
    if (!response.ok) requestError(response.status);
    let result: {
      result?: { data?: Parameters<typeof superjson.deserialize>[0] };
    };
    try {
      result = await response.json();
    } catch {
      throw new LineCardAccountError(
        "REQUEST",
        "目前無法讀取卡片資料，請稍後重試。"
      );
    }
    if (!result.result?.data)
      throw new LineCardAccountError(
        "REQUEST",
        "目前卡片服務尚未準備好，請稍後重試。"
      );
    return superjson.deserialize<T>(result.result.data);
  }

  async function fetchImage(id: string, preview = false) {
    if (!/^[0-9a-f-]{36}$/i.test(id))
      throw new LineCardAccountError("REQUEST", "卡片編號格式不正確。");
    let response: Response;
    const headers = await authHeaders();
    try {
      response = await boundedFetch(
        `/api/my-cards/${encodeURIComponent(id)}/${preview ? "preview" : "image"}`,
        { headers, cache: "no-store", credentials: "same-origin" }
      );
    } catch {
      throw new LineCardAccountError(
        "UNAVAILABLE",
        "圖片載入失敗，請稍後重試。"
      );
    }
    if (!response.ok) requestError(response.status);
    const mime = response.headers.get("content-type")?.split(";")[0];
    if (mime !== (preview ? "image/jpeg" : "image/png"))
      throw new LineCardAccountError(
        "REQUEST",
        "無法讀取完整卡片圖片，請稍後重試。"
      );
    return response.blob();
  }

  async function share(
    input: CardShareInput,
    isActive: () => boolean = () => true
  ): Promise<{ status: "success" | "cancelled" }> {
    const sdk = await getSdk();
    if (!sdk.isLoggedIn())
      throw new LineCardAccountError(
        "AUTH",
        "請從 LINE 官方帳號重新開啟，再選擇好友分享。"
      );
    if (!sdk.isInClient() || !sdk.isApiAvailable("shareTargetPicker")) {
      throw new LineCardAccountError(
        "UNAVAILABLE",
        "目前無法使用 LINE 好友選擇器。請確認已在 LINE 內開啟、更新 LINE，並由管理員啟用 shareTargetPicker；也可下載圖片後手動傳給好友。"
      );
    }
    if (!isActive()) return { status: "cancelled" };
    const ticket = await rpc<CardShareTicket>("createShare", input);
    let outcome: "success" | "cancelled" | "failed" = "cancelled";
    if (isActive()) {
      try {
        for (const value of [ticket.originalUrl, ticket.previewUrl]) {
          const url = new URL(value);
          if (
            url.origin !== PRAYER_SITE_ORIGIN ||
            !url.pathname.startsWith("/api/card-shares/")
          )
            throw new Error("Invalid share image URL");
        }
        const result = await sdk.shareTargetPicker(
          [
            {
              type: "image",
              originalContentUrl: ticket.originalUrl,
              previewImageUrl: ticket.previewUrl,
            },
          ],
          { isMultiple: true }
        );
        outcome =
          result && result.status === "success" ? "success" : "cancelled";
      } catch {
        outcome = "failed";
      }
    }
    if (outcome === "success") return { status: "success" };
    try {
      const revoked = await rpc<{ revoked: true }>("revokeShare", {
        shareId: ticket.shareId,
      });
      if (!revoked.revoked) throw new Error("Revocation not confirmed");
    } catch {
      throw new LineCardRevocationError(ticket.shareId);
    }
    if (outcome === "failed")
      throw new LineCardAccountError(
        "UNAVAILABLE",
        "目前未能完成分享，請重新選擇好友；也可下載圖片後手動傳送。"
      );
    return { status: "cancelled" };
  }

  return {
    list: (page = 1) => rpc<CollectedCardList>("list", { page }),
    collect: (input: CardUploadInput) =>
      rpc<CardCollectResult>("collect", input),
    remove: (id: string) =>
      rpc<{ removed: true }>("remove", { id, confirm: true }),
    fetchImage,
    share,
    revoke: (shareId: string) =>
      rpc<{ revoked: true }>("revokeShare", { shareId }),
  };
}

const service = createCardAccountService();
export const listMyCards = (page = 1) => service.list(page);
export const fetchMyCardImage = (id: string, preview = false) =>
  service.fetchImage(id, preview);
export const removeMyCard = (id: string) => service.remove(id);
export const collectMyCard = (input: CardUploadInput) => service.collect(input);
export const shareCompleteCard = (
  input: CardShareInput,
  isActive?: () => boolean
) => service.share(input, isActive);
export const revokeCardShare = (shareId: string) => service.revoke(shareId);

export async function createCardUploadInput(
  cardData: unknown,
  blob: Blob
): Promise<CardUploadInput> {
  if (blob.type !== "image/png" || blob.size > MAX_CARD_PNG_BYTES)
    throw new LineCardAccountError(
      "REQUEST",
      "收藏與分享需使用不超過 5 MiB 的完整 PNG，請重新產生卡片圖片。"
    );
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 32768)
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 32768)));
  return {
    cardData: collectionCardDataSchema.parse(cardData),
    pngBase64: btoa(chunks.join("")),
    consent: true,
  };
}
