"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { Icon } from "./icons";
import type { IconName } from "./icons";
import { usePatrol } from "./patrol-provider";
import { DocumentLink } from "./ui";

const navigation: { href: string; label: string; short: string; icon: IconName }[] = [
  { href: "/", label: "今見るべきこと", short: "ホーム", icon: "home" },
  { href: "/rounds", label: "巡回・履歴", short: "巡回", icon: "rounds" },
  { href: "/points", label: "点検マスタ", short: "マスタ", icon: "points" },
  { href: "/backup", label: "バックアップ", short: "保存", icon: "backup" },
  { href: "/about", label: "このデモについて", short: "デモ概要", icon: "info" },
];

function subscribeToPath(check: () => void) {
  window.addEventListener("popstate", check);
  return () => window.removeEventListener("popstate", check);
}

export function useBrowserPath() {
  return useSyncExternalStore(
    subscribeToPath,
    () => window.location.pathname,
    () => "",
  );
}

export function AppFrame({ children }: { children: ReactNode }) {
  const path = useBrowserPath();
  const { state } = usePatrol();

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
        // The online application remains available if the browser blocks installation.
      });
    }
  }, []);

  return (
    <div className="app-frame">
      <a className="skip-link" href="#main-content">
        本文へ移動
      </a>
      <aside className="sidebar">
        <DocumentLink href="/" className="brand">
          <span className="brand-mark">
            <Icon name="brand" size={25} />
          </span>
          <span>
            事務所の
            <br className="desktop-break" />
            巡回点検チェック
          </span>
        </DocumentLink>
        <nav aria-label="メインメニュー" className="navigation">
          {navigation.map(({ href, label, short, icon }) => {
            const current = path === href || (href !== "/" && path.startsWith(`${href}/`));
            return (
              <DocumentLink
                key={href}
                href={href}
                aria-label={label}
                aria-current={current ? "page" : undefined}
                className="nav-link"
              >
                <Icon name={icon} size={19} />
                <span className="nav-wide">{label}</span>
                <span className="nav-short">{short}</span>
              </DocumentLink>
            );
          })}
        </nav>
        <div className="sidebar-footer">
          <div className="site-mark">
            <Icon name="pin" size={16} />
          </div>
          <div>
            <strong>{state?.status === "ready" ? state.data.facility : "駅前オフィス"}</strong>
            <small>デモ用の架空データです</small>
          </div>
        </div>
      </aside>
      <main id="main-content" className="main-content" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
