import { parseBackup, validateData } from "./backup";
import { createSeed } from "./seed";
import type { Data } from "./types";

export const STORAGE_KEY = "fpc:v1";
export const RECOVERY_KEY = `${STORAGE_KEY}:recovery`;

export type StorageAccess = Pick<Storage, "getItem" | "setItem">;
export type StorageState =
  | { status: "ready"; data: Data; raw: string }
  | { status: "missing"; raw: null }
  | { status: "corrupt"; raw: string; message: string }
  | { status: "unavailable"; message: string };

export type EditGuard = {
  original: unknown;
  select: (data: Data) => unknown;
  message?: string;
};

const readError =
  "このブラウザでは保存データを読み取れません。サイトの保存設定を確認してください。";
const writeError = "データを保存できません。ブラウザの空き容量や保存設定を確認してください。";
const conflictError =
  "別のタブで保存データが更新されました。最新の内容を開き直してから操作してください。";

function currentValue(storage: StorageAccess, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    throw new Error(readError);
  }
}

function writeValue(storage: StorageAccess, key: string, value: string): void {
  try {
    storage.setItem(key, value);
  } catch {
    throw new Error(writeError);
  }
}

export function readData(storage: StorageAccess): StorageState {
  let raw: string | null;
  try {
    raw = currentValue(storage, STORAGE_KEY);
  } catch {
    return { status: "unavailable", message: readError };
  }
  if (raw === null) {
    return { status: "missing", raw };
  }

  try {
    // Reading a previously saved record must still work if the device clock moved back.
    return { status: "ready", data: parseBackup(raw), raw };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "データ形式が正しくありません。";
    return {
      status: "corrupt",
      raw,
      message: `保存データを読み取れませんでした。元の保存内容を保持しています。${detail}`,
    };
  }
}

export function initializeData(storage: StorageAccess, now: Date): StorageState {
  const state = readData(storage);
  if (state.status !== "missing") {
    return state;
  }

  try {
    const data = createSeed(now);
    const raw = JSON.stringify(data);
    if (currentValue(storage, STORAGE_KEY) !== null) {
      return readData(storage);
    }
    writeValue(storage, STORAGE_KEY, raw);
    return { status: "ready", data, raw };
  } catch (error) {
    return { status: "unavailable", message: error instanceof Error ? error.message : writeError };
  }
}

function snapshot(value: unknown): string | undefined {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return item;
    }
    const entries = Object.entries(item).sort(([first], [second]) => first.localeCompare(second));
    return Object.fromEntries(entries);
  });
}

export function updateData(
  storage: StorageAccess,
  mutate: (data: Data) => Data,
  guard?: EditGuard,
): Data {
  const state = readData(storage);
  if (state.status !== "ready") {
    throw new Error(state.status === "missing" ? conflictError : state.message);
  }
  if (guard && snapshot(guard.select(state.data)) !== snapshot(guard.original)) {
    throw new Error(guard.message ?? conflictError);
  }

  const data = validateData(mutate(state.data));
  const raw = JSON.stringify(data);
  if (currentValue(storage, STORAGE_KEY) !== state.raw) {
    throw new Error(conflictError);
  }
  writeValue(storage, STORAGE_KEY, raw);
  return data;
}

function preserveCorruptData(storage: StorageAccess, raw: string): void {
  for (let number = 1; ; number += 1) {
    const key = number === 1 ? RECOVERY_KEY : `${RECOVERY_KEY}:${number}`;
    const existing = currentValue(storage, key);
    if (existing === raw) {
      return;
    }
    if (existing === null) {
      writeValue(storage, key, raw);
      return;
    }
  }
}

export function replaceData(storage: StorageAccess, replacement: Data, expectedRaw: string | null) {
  const data = validateData(replacement);
  const raw = JSON.stringify(data);
  const state = readData(storage);
  if (state.status === "unavailable") {
    throw new Error(state.message);
  }
  if (state.raw !== expectedRaw) {
    throw new Error(conflictError);
  }
  if (state.status === "corrupt") {
    preserveCorruptData(storage, state.raw);
  }
  if (currentValue(storage, STORAGE_KEY) !== expectedRaw) {
    throw new Error(conflictError);
  }
  writeValue(storage, STORAGE_KEY, raw);
  return data;
}

export async function withDataLock<T>(action: () => T): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request(STORAGE_KEY, () => action());
  }
  return action();
}
