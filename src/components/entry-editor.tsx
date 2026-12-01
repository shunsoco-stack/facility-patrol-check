"use client";

import { useId, useState } from "react";
import type { FormEvent } from "react";
import { localDate, localDateTime, localTime } from "@/lib/dates";
import { requiresExclusionConfirmation } from "@/lib/rounds";
import type { Entry, Round } from "@/lib/types";
import { ConfirmDialog } from "./confirm-dialog";
import { Icon } from "./icons";

type EntryStatus = NonNullable<Entry["status"]>;
type EntryFields = {
  status: EntryStatus;
  description: string;
  due: string;
  confirmExclusion?: boolean;
};

export const entryLabels: Record<EntryStatus, string> = {
  normal: "異常なし",
  abnormal: "異常あり",
  excluded: "対象外",
};

export function EntryEditor({
  entry,
  round,
  inspectors,
  busy,
  onRecord,
  onResolve,
}: {
  entry: Entry;
  round: Round;
  inspectors: string[];
  busy: boolean;
  onRecord: (fields: EntryFields) => Promise<void>;
  onResolve: (by: string) => Promise<void>;
}) {
  const [status, setStatus] = useState(entry.status);
  const [description, setDescription] = useState(entry.finding?.description ?? "");
  const [due, setDue] = useState(entry.finding?.due ?? "");
  const [by, setBy] = useState("");
  const [confirming, setConfirming] = useState(false);
  const radioGroup = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!status) return;
    if (requiresExclusionConfirmation(entry, status)) {
      setConfirming(true);
    } else {
      void onRecord({ status, description, due });
    }
  }

  return (
    <>
      {!round.completedAt && (
        <form className="form-stack" onSubmit={submit}>
          <fieldset className="status-options">
            <legend>点検結果</legend>
            <div className="status-grid">
              {(Object.keys(entryLabels) as EntryStatus[]).map((choice) => (
                <label
                  key={choice}
                  className={`status-choice ${status === choice ? "status-selected" : ""}`}
                >
                  <input
                    type="radio"
                    name={radioGroup}
                    checked={status === choice}
                    onChange={() => setStatus(choice)}
                    required
                  />
                  {entryLabels[choice]}
                </label>
              ))}
            </div>
          </fieldset>
          {status === "abnormal" && (
            <>
              <label className="field">
                異常の内容（必須）
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={3}
                  required
                />
              </label>
              <label className="field">
                是正期限（必須・日本時間）
                <input
                  type="datetime-local"
                  min={localDateTime(round.startedAt)}
                  value={due}
                  onChange={(event) => setDue(event.target.value)}
                  required
                />
              </label>
            </>
          )}
          <div className="button-row">
            <button type="submit" className="button button-primary" disabled={busy}>
              結果を保存
            </button>
          </div>
        </form>
      )}
      {entry.finding && (
        <div className="resolution">
          <h3>是正の記録</h3>
          <p>{entry.finding.description}</p>
          <p className="field-help">期限 {entry.finding.due.replace("T", " ")}（日本時間）</p>
          {entry.finding.resolved ? (
            <p className="resolved">
              <Icon name="check" size={16} />
              対応済み · {entry.finding.resolved.by} · {localDate(entry.finding.resolved.at)}{" "}
              {localTime(entry.finding.resolved.at)}
            </p>
          ) : (
            <form
              className="button-row resolve-form"
              onSubmit={(event) => {
                event.preventDefault();
                void onResolve(by);
              }}
            >
              <label className="field">
                対応した担当者
                <select value={by} onChange={(event) => setBy(event.target.value)} required>
                  <option value="">担当者を選択</option>
                  {inspectors.map((inspector) => (
                    <option key={inspector}>{inspector}</option>
                  ))}
                </select>
              </label>
              <button type="submit" className="button button-secondary" disabled={busy}>
                <Icon name="check" size={18} />
                対応済みにする
              </button>
            </form>
          )}
        </div>
      )}
      {round.completedAt && !entry.finding && (
        <p className="field-help">
          点検結果は「{entry.status ? entryLabels[entry.status] : "未入力"}」です。
        </p>
      )}
      {confirming && (
        <ConfirmDialog
          title="重要ポイントを対象外にしますか？"
          confirmLabel="対象外に変更"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            void onRecord({ status: "excluded", description, due, confirmExclusion: true });
          }}
        >
          <p>この巡回の「{entry.point.check}」に記録した異常と是正の情報が削除されます。</p>
        </ConfirmDialog>
      )}
    </>
  );
}
