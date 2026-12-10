import { Flower2, KeyRound } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";

export default function PortalShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const isMyCardsRoute = location === "/portal/my-cards";

  return (
    <div className="portal-app">
      <header className="portal-header">
        <div className="portal-header-inner">
          <Link
            href="/portal"
            className="brand-lockup"
            aria-label="佛光普照祈福卡首頁"
          >
            <span className="brand-mark">
              <img className="brand-lotus" src="/foqicard/lotus-mark.svg" alt="" />
            </span>
            <span className="brand-wording">
              <strong>佛光普照</strong>
              <small>祈福卡線上申請</small>
            </span>
          </Link>
          <Link
            href="/admin/login"
            className="portal-admin-entry"
            aria-label="管理員入口，前往後台登入"
          >
            <KeyRound size={14} aria-hidden="true" />
            <span>管理員入口</span>
          </Link>
          <nav className="portal-primary-nav" aria-label="祈福卡功能">
            <Link
              href="/portal"
              aria-current={!isMyCardsRoute ? "page" : undefined}
            >
              申請祈福卡
            </Link>
            <Link
              href="/portal/my-cards"
              aria-current={isMyCardsRoute ? "page" : undefined}
            >
              我的卡片
            </Link>
          </nav>
        </div>
      </header>

      <main className="portal-main">{children}</main>

      <footer className="portal-footer">
        <div className="footer-lotus">
          <Flower2 size={17} />
        </div>
        <span>一念善願・福慧同行</span>
      </footer>
    </div>
  );
}
