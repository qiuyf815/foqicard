import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LIFF_ENTRY_KEY,
  LIFF_ID,
  LIFF_ORIGIN,
  PLAIN_WEB_URL,
  createLiffInitializer,
  shouldInitializeLiff,
  type LiffPageContext,
} from "../client/src/features/line/liffBootstrap";

type TestStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

type StorageFixture = {
  storage: TestStorage;
  values: Map<string, string>;
  getItem: ReturnType<typeof vi.fn>;
  setItem: ReturnType<typeof vi.fn>;
  removeItem: ReturnType<typeof vi.fn>;
};

type FakeSdk = {
  init: ReturnType<typeof vi.fn>;
  getProfile: ReturnType<typeof vi.fn>;
  getAccessToken: ReturnType<typeof vi.fn>;
  login: ReturnType<typeof vi.fn>;
};

const LINE_USER_AGENT =
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Line/14.20.0";
const BROWSER_USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0";

function pageContext(
  overrides: Partial<LiffPageContext> = {}
): LiffPageContext {
  return {
    origin: LIFF_ORIGIN,
    pathname: "/portal",
    search: "",
    hash: "",
    userAgent: BROWSER_USER_AGENT,
    ...overrides,
  };
}

function makeStorage(initial: Record<string, string> = {}): StorageFixture {
  const values = new Map(Object.entries(initial));
  const getItem = vi.fn((key: string) => values.get(key) ?? null);
  const setItem = vi.fn((key: string, value: string) => {
    values.set(key, value);
  });
  const removeItem = vi.fn((key: string) => {
    values.delete(key);
  });
  return {
    storage: { getItem, setItem, removeItem },
    values,
    getItem,
    setItem,
    removeItem,
  };
}

function makeSdk(): FakeSdk {
  return {
    init: vi.fn().mockResolvedValue(undefined),
    getProfile: vi.fn(),
    getAccessToken: vi.fn(),
    login: vi.fn(),
  };
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("LIFF bootstrap public contract", () => {
  it("exports the configured LIFF identifiers and plain web URL", () => {
    expect(LIFF_ID).toBe("2012620813-SVJWKIRl");
    expect(LIFF_ORIGIN).toBe("https://foqicard-xjkqkclb.manus.space");
    expect(LIFF_ENTRY_KEY).toBe("prayer-card-liff-entry:2012620813-SVJWKIRl");
    expect(PLAIN_WEB_URL).toBe(
      "https://foqicard-xjkqkclb.manus.space/portal?web=1"
    );
  });

  describe("shouldInitializeLiff", () => {
    it.each([
      ["the exact portal route", "/portal"],
      ["a portal child route", "/portal/apply"],
      ["the portal trailing-slash route", "/portal/"],
    ])(
      "accepts %s on the formal origin when LINE is present",
      (_label, pathname) => {
        expect(
          shouldInitializeLiff(
            pageContext({ pathname, userAgent: LINE_USER_AGENT })
          )
        ).toBe(true);
      }
    );

    it.each([
      ["a different origin", { origin: "https://example.test" }],
      [
        "the portal prefix without a route boundary",
        { pathname: "/portal-admin" },
      ],
      ["the portal prefix with extra text", { pathname: "/portal2" }],
      ["the home route", { pathname: "/" }],
    ])("rejects %s even with LINE evidence", (_label, overrides) => {
      expect(
        shouldInitializeLiff(
          pageContext({ ...overrides, userAgent: LINE_USER_AGENT })
        )
      ).toBe(false);
    });

    it("recognizes a LINE user agent", () => {
      expect(
        shouldInitializeLiff(pageContext({ userAgent: LINE_USER_AGENT }))
      ).toBe(true);
    });

    it.each([
      "liff.state=external-entry",
      "lineAppVersion=14.20.0",
      "access_token=access-token",
      "id_token=id-token",
      "context_token=context-token",
    ])("recognizes the LIFF-specific URL parameter %s", parameter => {
      expect(
        shouldInitializeLiff(pageContext({ search: `?${parameter}` }))
      ).toBe(true);
    });

    it("recognizes LIFF-specific parameters in the hash as well", () => {
      expect(
        shouldInitializeLiff(
          pageContext({ hash: "#access_token=access-token" })
        )
      ).toBe(true);
    });

    it("recognizes an OAuth return only when both code and state are present", () => {
      expect(
        shouldInitializeLiff(
          pageContext({ search: "?code=oauth-code&state=oauth-state" })
        )
      ).toBe(true);
      expect(
        shouldInitializeLiff(pageContext({ search: "?code=oauth-code" }))
      ).toBe(false);
      expect(
        shouldInitializeLiff(pageContext({ search: "?state=oauth-state" }))
      ).toBe(false);
    });

    it("recognizes the persisted session-entry marker", () => {
      const fixture = makeStorage({ [LIFF_ENTRY_KEY]: "1" });
      expect(
        shouldInitializeLiff(pageContext({ storage: fixture.storage }))
      ).toBe(true);
    });

    it("does not initialize ordinary direct browser visits", () => {
      expect(shouldInitializeLiff(pageContext())).toBe(false);
      expect(
        shouldInitializeLiff(
          pageContext({ search: "?campaign=summer", hash: "#section" })
        )
      ).toBe(false);
    });

    it("lets an exact web=1 query opt out even when LINE and the entry marker are present", () => {
      const fixture = makeStorage({ [LIFF_ENTRY_KEY]: "1" });
      expect(
        shouldInitializeLiff(
          pageContext({
            search: "?web=1",
            userAgent: LINE_USER_AGENT,
            storage: fixture.storage,
          })
        )
      ).toBe(false);
    });

    it.each([
      "?web=1&access_token=real-token",
      "?web=1&id_token=real-token",
      "?web=1&context_token=real-token",
      "?web=1&liff.state=external-entry",
      "?web=1&code=oauth-code&state=oauth-state",
    ])("does not let web=1 hide real LIFF parameters in %s", search => {
      const fixture = makeStorage();
      expect(
        shouldInitializeLiff(pageContext({ search, storage: fixture.storage }))
      ).toBe(true);
    });
  });

  describe("createLiffInitializer", () => {
    it("skips direct, preview, and admin contexts without loading the SDK", async () => {
      const loadSdk = vi.fn();
      const initializer = createLiffInitializer(loadSdk);

      await expect(initializer(pageContext())).resolves.toEqual({
        status: "skipped",
      });
      await expect(
        initializer(
          pageContext({ pathname: "/admin", userAgent: LINE_USER_AGENT })
        )
      ).resolves.toEqual({ status: "skipped" });
      await expect(
        initializer(
          pageContext({
            origin: "https://foqicard-preview.manus.space",
            userAgent: LINE_USER_AGENT,
          })
        )
      ).resolves.toEqual({ status: "skipped" });
      expect(loadSdk).not.toHaveBeenCalled();
    });

    it("initializes from the native LINE user agent with the required SDK config", async () => {
      const fixture = makeStorage();
      const sdk = makeSdk();
      const loadSdk = vi.fn().mockResolvedValue(sdk);
      const initializer = createLiffInitializer(loadSdk);

      const result = await initializer(
        pageContext({ userAgent: LINE_USER_AGENT, storage: fixture.storage })
      );

      expect(result).toEqual({ status: "ready" });
      expect(loadSdk).toHaveBeenCalledTimes(1);
      expect(sdk.init).toHaveBeenCalledTimes(1);
      expect(sdk.init).toHaveBeenCalledWith({
        liffId: LIFF_ID,
        withLoginOnExternalBrowser: false,
      });
      expect(sdk.getProfile).not.toHaveBeenCalled();
      expect(sdk.getAccessToken).not.toHaveBeenCalled();
      expect(sdk.login).not.toHaveBeenCalled();
    });

    it("initializes an external LIFF entry in an ordinary browser when storage works", async () => {
      const fixture = makeStorage();
      const sdk = makeSdk();
      const loadSdk = vi.fn().mockResolvedValue(sdk);
      const initializer = createLiffInitializer(loadSdk);

      const result = await initializer(
        pageContext({
          search: "?liff.state=external-entry",
          storage: fixture.storage,
        })
      );

      expect(result).toEqual({ status: "ready" });
      expect(loadSdk).toHaveBeenCalledTimes(1);
      expect(fixture.values.get(LIFF_ENTRY_KEY)).toBe("1");
    });

    it("marks the entry before loading the SDK to preserve redirect routing", async () => {
      const events: string[] = [];
      const sdk = makeSdk();
      let entryMarker: string | null = null;
      const storage: TestStorage = {
        getItem: vi.fn(() => {
          events.push("getItem");
          return entryMarker;
        }),
        setItem: vi.fn((key: string, value: string) => {
          events.push(`setItem:${key}:${value}`);
          if (key === LIFF_ENTRY_KEY) entryMarker = value;
        }),
        removeItem: vi.fn(() => {
          events.push("removeItem");
        }),
      };
      const loadSdk = vi.fn(async () => {
        events.push("loadSdk");
        return sdk;
      });
      const initializer = createLiffInitializer(loadSdk);

      await initializer(
        pageContext({
          search: "?code=oauth-code&state=oauth-state",
          storage,
        })
      );

      expect(
        events.indexOf(`setItem:${LIFF_ENTRY_KEY}:1`)
      ).toBeGreaterThanOrEqual(0);
      expect(events.indexOf(`setItem:${LIFF_ENTRY_KEY}:1`)).toBeLessThan(
        events.indexOf("loadSdk")
      );
    });

    it("fails an external LIFF entry when session storage is unavailable", async () => {
      const loadSdk = vi.fn();
      const initializer = createLiffInitializer(loadSdk);

      await expect(
        initializer(pageContext({ search: "?liff.state=external-entry" }))
      ).resolves.toEqual({ status: "failed", reason: "storage" });
      expect(loadSdk).not.toHaveBeenCalled();
    });

    it("fails an external LIFF entry when storage methods throw", async () => {
      const blockedStorage: TestStorage = {
        getItem: vi.fn(() => {
          throw new Error("storage blocked");
        }),
        setItem: vi.fn(() => {
          throw new Error("storage blocked");
        }),
        removeItem: vi.fn(() => {
          throw new Error("storage blocked");
        }),
      };
      const loadSdk = vi.fn();
      const initializer = createLiffInitializer(loadSdk);

      await expect(
        initializer(
          pageContext({
            search: "?liff.state=external-entry",
            storage: blockedStorage,
          })
        )
      ).resolves.toEqual({ status: "failed", reason: "storage" });
      expect(loadSdk).not.toHaveBeenCalled();
    });

    it("still initializes native LINE when storage is blocked", async () => {
      const blockedStorage: TestStorage = {
        getItem: vi.fn(() => {
          throw new Error("storage blocked");
        }),
        setItem: vi.fn(() => {
          throw new Error("storage blocked");
        }),
        removeItem: vi.fn(() => {
          throw new Error("storage blocked");
        }),
      };
      const sdk = makeSdk();
      const loadSdk = vi.fn().mockResolvedValue(sdk);
      const initializer = createLiffInitializer(loadSdk);

      await expect(
        initializer(
          pageContext({
            userAgent: LINE_USER_AGENT,
            storage: blockedStorage,
          })
        )
      ).resolves.toEqual({ status: "ready" });
      expect(loadSdk).toHaveBeenCalledTimes(1);
      expect(sdk.init).toHaveBeenCalledTimes(1);
    });

    it("does not load the SDK for the plain web URL even in LINE with a marker", async () => {
      const fixture = makeStorage({ [LIFF_ENTRY_KEY]: "1" });
      const loadSdk = vi.fn();
      const initializer = createLiffInitializer(loadSdk);
      const context = pageContext({
        search: "?web=1",
        userAgent: LINE_USER_AGENT,
        storage: fixture.storage,
      });

      await expect(initializer(context)).resolves.toEqual({
        status: "skipped",
      });
      expect(loadSdk).not.toHaveBeenCalled();
      expect(fixture.setItem).not.toHaveBeenCalled();
    });

    it("initializes when web=1 is mixed with a real LIFF parameter", async () => {
      const fixture = makeStorage();
      const sdk = makeSdk();
      const loadSdk = vi.fn().mockResolvedValue(sdk);
      const initializer = createLiffInitializer(loadSdk);

      await expect(
        initializer(
          pageContext({
            search: "?web=1&access_token=real-token",
            storage: fixture.storage,
          })
        )
      ).resolves.toEqual({ status: "ready" });
      expect(loadSdk).toHaveBeenCalledTimes(1);
    });

    it("does not mutate the URL or call browser login/profile/token APIs", async () => {
      const pushState = vi.fn();
      const replaceState = vi.fn();
      vi.stubGlobal("history", { pushState, replaceState });
      const fixture = makeStorage();
      const sdk = makeSdk();
      const loadSdk = vi.fn().mockResolvedValue(sdk);
      const initializer = createLiffInitializer(loadSdk);
      const context = pageContext({
        search: "?liff.state=external-entry",
        hash: "#section",
        storage: fixture.storage,
      });

      await initializer(context);

      expect(context.search).toBe("?liff.state=external-entry");
      expect(context.hash).toBe("#section");
      expect(pushState).not.toHaveBeenCalled();
      expect(replaceState).not.toHaveBeenCalled();
      expect(sdk.getProfile).not.toHaveBeenCalled();
      expect(sdk.getAccessToken).not.toHaveBeenCalled();
      expect(sdk.login).not.toHaveBeenCalled();
    });

    it("shares one singleton promise while pending and after completion", async () => {
      const fixture = makeStorage();
      const sdk = makeSdk();
      const sdkDeferred = deferred<FakeSdk>();
      const loadSdk = vi.fn(() => sdkDeferred.promise);
      const initializer = createLiffInitializer(loadSdk);
      const context = pageContext({
        userAgent: LINE_USER_AGENT,
        storage: fixture.storage,
      });

      const first = initializer(context);
      const second = initializer(context);
      await Promise.resolve();
      expect(loadSdk).toHaveBeenCalledTimes(1);
      sdkDeferred.resolve(sdk);

      await expect(first).resolves.toEqual({ status: "ready" });
      await expect(second).resolves.toEqual({ status: "ready" });
      await expect(initializer(context)).resolves.toEqual({ status: "ready" });
      expect(loadSdk).toHaveBeenCalledTimes(1);
      expect(sdk.init).toHaveBeenCalledTimes(1);
    });

    it.each([
      ["loader", () => Promise.reject(new Error("loader failed"))],
      [
        "SDK init",
        () =>
          Promise.resolve({
            init: vi.fn().mockRejectedValue(new Error("init failed")),
          }),
      ],
    ])(
      "maps a rejected %s to failed sdk and removes the entry marker",
      async (_label, loadSdk) => {
        const fixture = makeStorage();
        const initializer = createLiffInitializer(loadSdk);
        const errorSpy = vi
          .spyOn(console, "error")
          .mockImplementation(() => undefined);
        const warnSpy = vi
          .spyOn(console, "warn")
          .mockImplementation(() => undefined);

        await expect(
          initializer(
            pageContext({
              userAgent: LINE_USER_AGENT,
              storage: fixture.storage,
            })
          )
        ).resolves.toEqual({ status: "failed", reason: "sdk" });
        expect(fixture.values.has(LIFF_ENTRY_KEY)).toBe(false);
        expect(fixture.removeItem).toHaveBeenCalledWith(LIFF_ENTRY_KEY);
        expect(errorSpy).not.toHaveBeenCalled();
        expect(warnSpy).not.toHaveBeenCalled();
      }
    );

    it("caches a failed attempt in the singleton and does not retry it", async () => {
      const fixture = makeStorage();
      const loadSdk = vi.fn().mockRejectedValue(new Error("loader failed"));
      const initializer = createLiffInitializer(loadSdk);
      const context = pageContext({
        userAgent: LINE_USER_AGENT,
        storage: fixture.storage,
      });

      await expect(initializer(context)).resolves.toEqual({
        status: "failed",
        reason: "sdk",
      });
      await expect(initializer(context)).resolves.toEqual({
        status: "failed",
        reason: "sdk",
      });
      expect(loadSdk).toHaveBeenCalledTimes(1);
    });

    it("times out a pending SDK loader, cleans its timer, and absorbs a late rejection", async () => {
      vi.useFakeTimers();
      const fixture = makeStorage();
      const loaderDeferred = deferred<FakeSdk>();
      const loadSdk = vi.fn(() => loaderDeferred.promise);
      const initializer = createLiffInitializer(loadSdk, 1_000);
      const unhandled: unknown[] = [];
      const onUnhandled = (reason: unknown) => unhandled.push(reason);
      process.on("unhandledRejection", onUnhandled);

      try {
        const resultPromise = initializer(
          pageContext({
            userAgent: LINE_USER_AGENT,
            storage: fixture.storage,
          })
        );
        await vi.advanceTimersByTimeAsync(1_000);
        await expect(resultPromise).resolves.toEqual({
          status: "failed",
          reason: "timeout",
        });
        expect(vi.getTimerCount()).toBe(0);
        expect(fixture.removeItem).toHaveBeenCalledWith(LIFF_ENTRY_KEY);

        loaderDeferred.reject(new Error("late loader failure"));
        await Promise.resolve();
        await Promise.resolve();
        expect(unhandled).toEqual([]);
      } finally {
        process.off("unhandledRejection", onUnhandled);
      }
    });

    it("times out a pending SDK init and cleans its timer", async () => {
      vi.useFakeTimers();
      const fixture = makeStorage();
      const initDeferred = deferred<void>();
      const sdk = makeSdk();
      sdk.init.mockReturnValue(initDeferred.promise);
      const loadSdk = vi.fn().mockResolvedValue(sdk);
      const initializer = createLiffInitializer(loadSdk, 1_000);

      const resultPromise = initializer(
        pageContext({
          userAgent: LINE_USER_AGENT,
          storage: fixture.storage,
        })
      );
      await vi.advanceTimersByTimeAsync(1_000);
      await expect(resultPromise).resolves.toEqual({
        status: "failed",
        reason: "timeout",
      });
      expect(vi.getTimerCount()).toBe(0);
      expect(fixture.removeItem).toHaveBeenCalledWith(LIFF_ENTRY_KEY);

      initDeferred.reject(new Error("late init failure"));
      await Promise.resolve();
      await Promise.resolve();
    });

    it("cleans its timeout after a successful initialization", async () => {
      vi.useFakeTimers();
      const fixture = makeStorage();
      const sdk = makeSdk();
      const initializer = createLiffInitializer(
        vi.fn().mockResolvedValue(sdk),
        1_000
      );

      await expect(
        initializer(
          pageContext({
            userAgent: LINE_USER_AGENT,
            storage: fixture.storage,
          })
        )
      ).resolves.toEqual({ status: "ready" });
      expect(vi.getTimerCount()).toBe(0);
    });
  });
});
