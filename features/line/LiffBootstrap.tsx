import { useEffect, useState, type ReactNode } from "react";
import {
  initializeLiff,
  PLAIN_WEB_URL,
  readLiffPageContext,
  shouldInitializeLiff,
  type LiffInitResult,
  type LiffPageContext,
} from "./liffBootstrap";
import "./liffBootstrap.css";

type Props = {
  children: ReactNode;
  context?: LiffPageContext;
  initialize?: (context: LiffPageContext) => Promise<LiffInitResult>;
};

export default function LiffBootstrap({
  children,
  context,
  initialize = initializeLiff,
}: Props) {
  const [pageContext] = useState(() => context ?? readLiffPageContext());
  const [result, setResult] = useState<LiffInitResult | { status: "loading" }>(
    () =>
      shouldInitializeLiff(pageContext)
        ? { status: "loading" }
        : { status: "skipped" }
  );

  useEffect(() => {
    if (!shouldInitializeLiff(pageContext)) return;
    let active = true;
    void initialize(pageContext)
      .then(value => {
        if (active) setResult(value);
      })
      .catch(() => {
        if (active) setResult({ status: "failed", reason: "sdk" });
      });
    return () => {
      active = false;
    };
  }, [initialize, pageContext]);

  if (result.status === "ready" || result.status === "skipped") return children;

  return (
    <main className="liff-state-page">
      <section className="liff-state-card" aria-labelledby="liff-state-title">
        <img src="/lotus-mark.svg" alt="" width="48" height="48" />
        {result.status === "loading" ? (
          <div role="status" aria-live="polite">
            <h1 id="liff-state-title">正在開啟祈福卡申請頁面</h1>
            <p>正在確認 LINE 連線，請稍候。</p>
          </div>
        ) : (
          <>
            <div role="alert">
              <h1 id="liff-state-title">目前無法完成 LINE 連線</h1>
              <p>
                本次連線失敗不會自動送出新的申請。請確認網路後重試，或使用一般網頁繼續。
              </p>
            </div>
            <div className="liff-state-actions">
              <button type="button" onClick={() => window.location.reload()}>
                重新載入
              </button>
              <a href={PLAIN_WEB_URL}>使用一般網頁申請</a>
            </div>
            <p className="liff-state-help">
              若 LINE 內仍無法開啟，可從右上角選單選擇在手機瀏覽器開啟。
            </p>
          </>
        )}
      </section>
    </main>
  );
}
