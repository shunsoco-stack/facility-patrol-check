"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { deleteRoute, saveRoute } from "@/lib/points";
import type { Point, Route } from "@/lib/types";
import { ConfirmDialog } from "./confirm-dialog";
import { Icon } from "./icons";
import { usePatrol } from "./patrol-provider";
import { EmptyState, errorMessage, Notice } from "./ui";

export function RouteForm({
  original,
  points,
  onClose,
}: {
  original: Route | null;
  points: Point[];
  onClose: (message?: string) => void;
}) {
  const { save } = usePatrol();
  const [name, setName] = useState(original?.name ?? "");
  const [pointIds, setPointIds] = useState<string[]>(original?.pointIds ?? []);
  const [adding, setAdding] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const nameField = useRef<HTMLInputElement>(null);
  const available = points.filter((point) => !pointIds.includes(point.id));

  useEffect(() => {
    const trigger = document.activeElement;
    nameField.current?.focus();
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  async function update(mutate: Parameters<typeof save>[0], id: string, success: string) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await save(mutate, {
        original: original ?? undefined,
        select: (data) => data.routes.find((route) => route.id === id),
        message: "別のタブでこの順路が変更されました。編集を閉じて開き直してください。",
      });
      onClose(success);
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const id = original?.id ?? crypto.randomUUID();
    void update((data) => saveRoute(data, { id, name, pointIds }), id, "順路を保存しました。");
  }

  function move(index: number, offset: number) {
    const next = [...pointIds];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    setPointIds(next);
  }

  return (
    <section className="panel form-panel">
      <h2>{original ? "順路を編集" : "順路を追加"}</h2>
      <form className="form-stack" onSubmit={submit}>
        <label className="field">
          順路名
          <input
            ref={nameField}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </label>
        <fieldset className="form-stack">
          <legend>点検の順番</legend>
          {pointIds.length === 0 ? (
            <EmptyState>点検ポイントを1件以上追加してください。</EmptyState>
          ) : (
            <ol className="ordered-points">
              {pointIds.map((id, index) => {
                const label =
                  points.find((point) => point.id === id)?.check ?? "削除された点検ポイント";
                return (
                  <li key={id}>
                    <span>
                      {index + 1}. {label}
                    </span>
                    <div className="order-actions">
                      <button
                        type="button"
                        className="icon-link"
                        aria-label={`${label}を上へ`}
                        disabled={index === 0}
                        onClick={() => move(index, -1)}
                      >
                        <Icon name="up" size={18} />
                      </button>
                      <button
                        type="button"
                        className="icon-link"
                        aria-label={`${label}を下へ`}
                        disabled={index === pointIds.length - 1}
                        onClick={() => move(index, 1)}
                      >
                        <Icon name="down" size={18} />
                      </button>
                      <button
                        type="button"
                        className="icon-link"
                        aria-label={`${label}を順路から外す`}
                        onClick={() => setPointIds(pointIds.filter((pointId) => pointId !== id))}
                      >
                        <Icon name="remove" size={18} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          <div className="button-row resolve-form">
            <label className="field">
              追加する点検ポイント
              <select value={adding} onChange={(event) => setAdding(event.target.value)}>
                <option value="">点検ポイントを選択</option>
                {available.map((point) => (
                  <option key={point.id} value={point.id}>
                    {point.number} · {point.check}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="button button-secondary"
              disabled={!available.some((point) => point.id === adding)}
              onClick={() => {
                setPointIds([...pointIds, adding]);
                setAdding("");
              }}
            >
              <Icon name="plus" size={18} />
              順路に追加
            </button>
          </div>
        </fieldset>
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
          title="順路を削除しますか？"
          confirmLabel="削除する"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            void update(
              (data) => deleteRoute(data, original.id),
              original.id,
              "順路を削除しました。",
            );
          }}
        >
          <p>
            「{original.name}」が新規巡回の選択肢から外れます。過去の巡回記録には順路名が残ります。
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
