"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  initializeData,
  readData,
  replaceData,
  STORAGE_KEY,
  updateData,
  withDataLock,
} from "@/lib/storage";
import type { Data } from "@/lib/types";
import { DocumentLink, Notice } from "./ui";

type StoredState = ReturnType<typeof readData>;
type SaveGuard = Parameters<typeof updateData>[2];

type PatrolContext = {
  state: StoredState | null;
  now: Date | null;
  save: (mutate: (data: Data) => Data, guard?: SaveGuard) => Promise<Data>;
  replace: (data: Data, expectedRaw: string | null) => Promise<void>;
};

const Context = createContext<PatrolContext | null>(null);

const browserStorage = {
  getItem: (key: string) => window.localStorage.getItem(key),
  setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
};

export function PatrolProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StoredState | null>(null);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let mounted = true;

    function refreshClock() {
      setNow(new Date());
    }

    function syncStorage(event: StorageEvent) {
      if (event.key === STORAGE_KEY || event.key === null) {
        setState(readData(browserStorage));
      }
    }

    window.addEventListener("storage", syncStorage);
    window.addEventListener("focus", refreshClock);
    const timer = window.setInterval(refreshClock, 15_000);
    void withDataLock(() => initializeData(browserStorage, new Date())).then(
      (result) => {
        if (mounted) {
          setState(result);
          refreshClock();
        }
      },
      () => {
        if (mounted) {
          setState(readData(browserStorage));
          refreshClock();
        }
      },
    );

    return () => {
      mounted = false;
      window.removeEventListener("storage", syncStorage);
      window.removeEventListener("focus", refreshClock);
      window.clearInterval(timer);
    };
  }, []);

  async function save(mutate: (data: Data) => Data, guard?: SaveGuard) {
    return withDataLock(() => {
      try {
        return updateData(browserStorage, mutate, guard);
      } finally {
        setState(readData(browserStorage));
      }
    });
  }

  async function replace(data: Data, expectedRaw: string | null) {
    await withDataLock(() => {
      try {
        replaceData(browserStorage, data, expectedRaw);
      } finally {
        setState(readData(browserStorage));
      }
    });
  }

  return <Context.Provider value={{ state, now, save, replace }}>{children}</Context.Provider>;
}

export function usePatrol() {
  const context = useContext(Context);
  if (!context) throw new Error("巡回データの初期化が必要です。");
  return context;
}

export function DataScreen({ children }: { children: (data: Data, now: Date) => ReactNode }) {
  const { state, now } = usePatrol();
  if (!state || !now)
    return (
      <p className="loading-state" role="status">
        巡回データを読み込んでいます…
      </p>
    );
  if (state.status === "ready") return children(state.data, now);

  return (
    <Notice>
      <p>{state.status === "missing" ? "端末の保存データが見つかりません。" : state.message}</p>
      <DocumentLink href="/backup" className="text-link">
        バックアップ・復元を開く
      </DocumentLink>
    </Notice>
  );
}
