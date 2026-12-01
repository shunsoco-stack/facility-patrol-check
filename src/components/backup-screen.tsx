"use client";

import { useId, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { backupFilename, parseBackup, serializeBackup } from "@/lib/backup";
import { createCsv, csvFilename } from "@/lib/csv";
import { createSeed } from "@/lib/seed";
import type { Data } from "@/lib/types";
import { ConfirmDialog } from "./confirm-dialog";
import { Icon } from "./icons";
import { usePatrol } from "./patrol-provider";
import { errorMessage, Notice, PageHeading, PanelHeading } from "./ui";

type PendingReplacement =
  | { kind: "import"; raw: string | null; data: Data; filename: string }
  | { kind: "reset"; raw: string | null };

function download(contents: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function BackupScreen() {
  const { state, replace } = usePatrol();
  const inputId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const visibleRaw = useRef<string | null | undefined>(undefined);
  const [pending, setPending] = useState<PendingReplacement | null>(null);
  const [busy, setBusy] = useState<"reading" | "saving" | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; kind: "success" | "error" } | null>(
    null,
  );

  const raw = state && state.status !== "unavailable" ? state.raw : undefined;
  const data = state?.status === "ready" ? state.data : null;

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    const expectedRaw = visibleRaw.current === undefined ? raw : visibleRaw.current;
    visibleRaw.current = undefined;
    input.value = "";
    if (!file || expectedRaw === undefined || busy) return;

    setFeedback(null);
    setBusy("reading");
    try {
      const contents = await file.text().catch(() => {
        throw new Error("選んだファイルを開けませんでした。ファイルを選び直してください。");
      });
      const restored = parseBackup(contents, new Date());
      fileInput.current?.focus();
      setPending({ kind: "import", raw: expectedRaw, data: restored, filename: file.name });
    } catch (error) {
      setFeedback({ text: errorMessage(error), kind: "error" });
    } finally {
      setBusy(null);
    }
  }

  function prepareReset() {
    if (raw === undefined || busy) return;
    setFeedback(null);
    setPending({ kind: "reset", raw });
  }

  async function confirmReplacement() {
    if (!pending || busy) return;
    setPending(null);
    setBusy("saving");
    const importing = pending.kind === "import";
    try {
      await replace(importing ? pending.data : createSeed(new Date()), pending.raw);
      setFeedback({
        text: importing ? "バックアップを読み込みました。" : "既定のデモデータに戻しました。",
        kind: "success",
      });
    } catch (error) {
      setFeedback({ text: errorMessage(error), kind: "error" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeading
        title="バックアップ・復元"
        description="巡回記録をファイルに書き出したり、この端末のデータを復元したりできます。"
      />
      {!state && (
        <p className="loading-state" role="status">
          巡回データを読み込んでいます…
        </p>
      )}
      {state?.status === "missing" && <Notice kind="info">端末に保存データがありません。</Notice>}
      {(state?.status === "corrupt" || state?.status === "unavailable") && (
        <Notice>{state.message}</Notice>
      )}
      {feedback && <Notice kind={feedback.kind}>{feedback.text}</Notice>}
      {busy && (
        <Notice kind="info">
          {busy === "reading" ? "ファイルを確認しています…" : "データを保存しています…"}
        </Notice>
      )}

      <section className="panel form-panel">
        <PanelHeading title="データを書き出す" />
        <p className="field-help">JSONは復元用です。CSVには巡回記録と点検結果が出力されます。</p>
        <div className="button-row">
          <button
            type="button"
            className="button button-primary"
            disabled={!data || busy !== null}
            onClick={() => {
              if (data)
                download(serializeBackup(data), backupFilename(new Date()), "application/json");
            }}
          >
            <Icon name="download" />
            バックアップを書き出す（JSON）
          </button>
          <button
            type="button"
            className="button button-secondary"
            disabled={!data || busy !== null}
            onClick={() => {
              if (data)
                download(createCsv(data.rounds), csvFilename(new Date()), "text/csv;charset=utf-8");
            }}
          >
            <Icon name="download" />
            巡回記録を書き出す（CSV）
          </button>
          {state?.status === "corrupt" && (
            <button
              type="button"
              className="button button-secondary"
              disabled={busy !== null}
              onClick={() =>
                download(
                  state.raw,
                  backupFilename(new Date()).replace(/\.json$/, "-recovery.txt"),
                  "text/plain;charset=utf-8",
                )
              }
            >
              <Icon name="download" />
              元の保存内容をダウンロード
            </button>
          )}
        </div>
      </section>

      <section className="panel form-panel">
        <PanelHeading title="バックアップから復元" />
        <p className="field-help" id={`${inputId}-help`}>
          このアプリで書き出したJSONを選択してください。復元すると、この端末の記録とマスタが置き換わります。
        </p>
        <div className="file-control">
          <input
            ref={fileInput}
            type="file"
            id={inputId}
            accept=".json,application/json"
            aria-describedby={`${inputId}-help`}
            className="visually-hidden"
            disabled={raw === undefined}
            onClick={(event) => {
              if (busy) event.preventDefault();
              else visibleRaw.current = raw;
            }}
            onChange={selectFile}
          />
          <label className="button button-secondary" htmlFor={inputId}>
            <Icon name="upload" />
            バックアップを読み込む（JSON）
          </label>
        </div>
      </section>

      <section className="panel form-panel">
        <PanelHeading title="既定のデモデータに戻す" />
        <p className="field-help">
          現在の巡回記録とマスタを、その時点の日本時間に合わせたデモデータに置き換えます。
        </p>
        <div className="button-row">
          <button
            type="button"
            className="button button-danger"
            disabled={raw === undefined || busy !== null}
            onClick={prepareReset}
          >
            <Icon name="refresh" />
            既定データに戻す
          </button>
        </div>
      </section>

      {pending && (
        <ConfirmDialog
          title={
            pending.kind === "import"
              ? "バックアップを読み込みますか？"
              : "既定データに戻しますか？"
          }
          confirmLabel={pending.kind === "import" ? "読み込む" : "既定データに戻す"}
          onCancel={() => setPending(null)}
          onConfirm={confirmReplacement}
        >
          {pending.kind === "import" ? (
            <p>
              「{pending.filename}」から巡回記録 {pending.data.rounds.length}
              件とマスタを復元します。
            </p>
          ) : (
            <p>その時点の日本時間に合わせたデモデータをセットします。</p>
          )}
          <p>この端末の現在のデータが置き換わります。</p>
        </ConfirmDialog>
      )}
    </>
  );
}
