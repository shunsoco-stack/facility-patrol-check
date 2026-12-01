"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { deletePoint, savePoint } from "@/lib/points";
import type { Point } from "@/lib/types";
import { ConfirmDialog } from "./confirm-dialog";
import { usePatrol } from "./patrol-provider";
import { errorMessage, Notice } from "./ui";

export function PointForm({
  original,
  nextNumber,
  onClose,
}: {
  original: Point | null;
  nextNumber: number;
  onClose: (message?: string) => void;
}) {
  const { save } = usePatrol();
  const [number, setNumber] = useState(String(original?.number ?? nextNumber));
  const [location, setLocation] = useState(original?.location ?? "");
  const [check, setCheck] = useState(original?.check ?? "");
  const [importance, setImportance] = useState<Point["importance"]>(
    original?.importance ?? "normal",
  );
  const [required, setRequired] = useState(original?.required ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const numberField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const trigger = document.activeElement;
    numberField.current?.focus();
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  function guard(id: string) {
    return {
      original: original ?? undefined,
      select: (data: Parameters<typeof savePoint>[0]) =>
        data.points.find((point) => point.id === id),
      message: "別のタブでこの点検ポイントが変更されました。編集を閉じて開き直してください。",
    };
  }

  async function update(mutate: Parameters<typeof save>[0], id: string, success: string) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await save(mutate, guard(id));
      onClose(success);
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const id = original?.id ?? crypto.randomUUID();
    void update(
      (data) =>
        savePoint(data, { id, number: Number(number), location, check, importance, required }),
      id,
      "点検ポイントを保存しました。",
    );
  }

  return (
    <section className="panel form-panel">
      <h2>{original ? "点検ポイントを編集" : "点検ポイントを追加"}</h2>
      <form className="form-stack" onSubmit={submit}>
        <div className="field-pair">
          <label className="field">
            ポイント番号
            <input
              ref={numberField}
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={number}
              onChange={(event) => setNumber(event.target.value)}
              required
            />
          </label>
          <label className="field">
            重要度
            <select
              value={importance}
              onChange={(event) => setImportance(event.target.value as Point["importance"])}
            >
              <option value="normal">通常</option>
              <option value="important">重要</option>
            </select>
          </label>
        </div>
        <label className="field">
          場所
          <input value={location} onChange={(event) => setLocation(event.target.value)} required />
        </label>
        <label className="field">
          確認すること
          <input value={check} onChange={(event) => setCheck(event.target.value)} required />
        </label>
        <label className="check-field">
          <input
            type="checkbox"
            checked={required}
            onChange={(event) => setRequired(event.target.checked)}
          />
          巡回完了までに記録が必要
        </label>
        {error && <Notice>{error}</Notice>}
        <div className="button-row">
          <button type="submit" className="button button-primary" disabled={busy}>
            保存する
          </button>
          <button
            type="button"
            className="button button-secondary"
            disabled={busy}
            onClick={() => onClose()}
          >
            キャンセル
          </button>
          {original && (
            <button
              type="button"
              className="button button-outline-danger"
              disabled={busy}
              onClick={() => setConfirming(true)}
            >
              削除
            </button>
          )}
        </div>
      </form>
      {confirming && original && (
        <ConfirmDialog
          title="点検ポイントを削除しますか？"
          confirmLabel="削除する"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            void update(
              (data) => deletePoint(data, original.id),
              original.id,
              "点検ポイントを削除しました。",
            );
          }}
        >
          <p>
            「{original.check}
            」が点検マスタと順路から削除されます。完了済みの巡回記録には点検内容が残ります。
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
