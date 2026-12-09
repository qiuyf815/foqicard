import { PRAYER_LIFF_ID, PRAYER_SITE_ORIGIN } from "../../../../shared/line";

export const LIFF_ID = PRAYER_LIFF_ID;
export const LIFF_ORIGIN = PRAYER_SITE_ORIGIN;
export const LIFF_ENTRY_KEY = `prayer-card-liff-entry:${LIFF_ID}`;
export const PLAIN_WEB_URL = `${LIFF_ORIGIN}/portal?web=1`;

export type LiffPageContext = {
  origin: string;
  pathname: string;
  search: string;
  hash: string;
  userAgent: string;
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
};

export type LiffInitResult =
  | { status: "ready" | "skipped" }
  | { status: "failed"; reason: "sdk" | "timeout" | "storage" };

type LiffSdk = {
  init: (config: {
    liffId: string;
    withLoginOnExternalBrowser: boolean;
  }) => Promise<void>;
};

function isLineBrowser(context: LiffPageContext) {
  return /\bLine\//i.test(context.userAgent);
}

function hasLiffParameters(context: LiffPageContext) {
  const groups = [
    new URLSearchParams(context.search),
    new URLSearchParams(context.hash.replace(/^#/, "")),
  ];
  return groups.some(
    params =>
      Array.from(params.keys()).some(
        key =>
          key.startsWith("liff.") ||
          [
            "lineAppVersion",
            "access_token",
            "id_token",
            "context_token",
          ].includes(key)
      ) ||
      (params.has("code") && params.has("state"))
  );
}

function hasEntryMarker(context: LiffPageContext) {
  try {
    return context.storage?.getItem(LIFF_ENTRY_KEY) === "1";
  } catch {
    return false;
  }
}

export function shouldInitializeLiff(context: LiffPageContext) {
  const isPortal =
    context.pathname === "/portal" || context.pathname.startsWith("/portal/");
  if (context.origin !== LIFF_ORIGIN || !isPortal) return false;

  const hasParameters = hasLiffParameters(context);
  // A clean, explicit fallback URL doesn't force LINE authentication. Do not
  // bypass a real callback when a sensitive/LIFF parameter is still present.
  if (
    new URLSearchParams(context.search).get("web") === "1" &&
    !hasParameters
  ) {
    return false;
  }
  return isLineBrowser(context) || hasParameters || hasEntryMarker(context);
}

function removeEntryMarker(context: LiffPageContext) {
  try {
    context.storage?.removeItem(LIFF_ENTRY_KEY);
  } catch {
    // Private browsing may disable storage; no credentials are stored here.
  }
}

export function createLiffInitializer(
  loadSdk: () => Promise<LiffSdk>,
  timeoutMs = 15_000
) {
  let attempt: Promise<LiffInitResult> | undefined;

  return (context: LiffPageContext): Promise<LiffInitResult> => {
    if (!shouldInitializeLiff(context))
      return Promise.resolve({ status: "skipped" });
    if (attempt) return attempt;

    let markerSaved = false;
    try {
      context.storage?.setItem(LIFF_ENTRY_KEY, "1");
      markerSaved = context.storage?.getItem(LIFF_ENTRY_KEY) === "1";
    } catch {
      // LINE's UA allows the next page to initialize even without storage.
    }
    if (!markerSaved && !isLineBrowser(context)) {
      removeEntryMarker(context);
      attempt = Promise.resolve({ status: "failed", reason: "storage" });
      return attempt;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const initialize: Promise<LiffInitResult> = Promise.resolve()
      .then(loadSdk)
      .then(sdk =>
        sdk.init({ liffId: LIFF_ID, withLoginOnExternalBrowser: false })
      )
      .then(() => ({ status: "ready" as const }))
      .catch(() => ({ status: "failed" as const, reason: "sdk" as const }));
    const timeout = new Promise<LiffInitResult>(resolve => {
      timer = setTimeout(
        () => resolve({ status: "failed", reason: "timeout" }),
        timeoutMs
      );
    });
    attempt = Promise.race([initialize, timeout])
      .then(result => {
        if (result.status === "failed") removeEntryMarker(context);
        return result;
      })
      .finally(() => {
        if (timer !== undefined) clearTimeout(timer);
      });
    return attempt;
  };
}

export function readLiffPageContext(): LiffPageContext {
  let storage: LiffPageContext["storage"];
  try {
    storage = window.sessionStorage;
  } catch {
    // The ordinary website stays usable when browser storage is unavailable.
  }
  return {
    origin: window.location.origin,
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash,
    userAgent: window.navigator.userAgent,
    storage,
  };
}

export const initializeLiff = createLiffInitializer(async () => {
  const { default: liff } = await import("@line/liff");
  return liff;
});
