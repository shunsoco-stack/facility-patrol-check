"use client";

import { useEffect, useRef, useState } from "react";
import { localDate, localTime } from "@/lib/dates";
import { resolveFinding } from "@/lib/findings";
import { completeRound, recordEntry } from "@/lib/rounds";
import type { Entry, Round } from "@/lib/types";
import { EntryEditor, entryLabels } from "./entry-editor";
import { Icon } from "./icons";
import { usePatrol } from "./patrol-provider";
import { DocumentLink, errorMessage, Notice, PageHeading, PanelHeading } from "./ui";

function pointFromHash() {
  const hash = window.location.hash;
  if (!hash.startsWith("#point-")) return null;
  try {
    return decodeURIComponent(hash.slice(7));
  } catch {
    return null;
  }
}

export function RoundRecord({
  latestRound,
  inspectors,
}: {
  latestRound: Round;
  inspectors: string[];
}) {
  const { save } = usePatrol();
  const [round, setRound] = useState(latestRound);
  const [selected, setSelected] = useState<string | null>(pointFromHash);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const errorNotice = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (error) errorNotice.current?.focus();
  }, [error]);

  useEffect(() => {
    const pointId = pointFromHash();
    if (pointId !== null) document.getElementById(`point-${pointId}`)?.focus();
  }, []);

  const recorded = round.entries.filter((entry) => entry.status !== null).length;
  const remaining = round.entries.filter(
    (entry) => entry.point.required && entry.status === null,
  ).length;
  const changed = JSON.stringify(latestRound) !== JSON.stringify(round);

  async function update(mutate: Parameters<typeof save>[0], success: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updated = await save(mutate, {
        original: round,
        select: (latest) => latest.rounds.find((item) => item.id === round.id),
        message:
          "別のタブでこの巡回が変更されました。「最新の記録を開く」を押してからやり直してください。",
      });
      const current = updated.rounds.find((item) => item.id === round.id);
      if (current) setRound(current);
      setNotice(success);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  function reload() {
    setRound(latestRound);
    setRevision((value) => value + 1);
    setError("");
    setNotice("最新の巡回記録を開きました。");
  }

  return (
    <>
      <PageHeading
        title={round.routeName}
        description={`${round.inspector} · ${localDate(round.startedAt)} ${localTime(round.startedAt)} 開始`}
        action={
          <span className={`chip ${round.completedAt ? "chip-neutral" : "chip-green"}`}>
            {round.completedAt ? "完了" : "巡回中"}
          </span>
        }
      >
        <DocumentLink href="/rounds" className="text-link breadcrumb">
          <Icon name="back" size={16} />
          巡回・履歴
        </DocumentLink>
      </PageHeading>
      <section className="panel progress-panel" aria-labelledby="progress-title">
        <PanelHeading
          title="点検の進捗"
          action={
            <strong id="progress-title">
              {recorded} / {round.entries.length}件
            </strong>
          }
        />
        <progress aria-label="記録済みの点検ポイント" max={round.entries.length} value={recorded} />
        {round.completedAt && (
          <p className="field-help">
            完了日時 {localDate(round.completedAt)} {localTime(round.completedAt)}
          </p>
        )}
      </section>
      {changed && (
        <Notice kind="info">
          <p>別のタブで巡回記録が更新されています。</p>
          <button type="button" className="text-link" onClick={reload}>
            最新の記録を開く
          </button>
        </Notice>
      )}
      {error && (
        <div tabIndex={-1} ref={errorNotice}>
          <Notice>{error}</Notice>
        </div>
      )}
      {notice && <Notice kind="success">{notice}</Notice>}
      <ol className="entry-list">
        {round.entries.map((entry) => (
          <li
            className="panel entry-card"
            id={`point-${entry.point.id}`}
            key={entry.point.id}
            tabIndex={-1}
          >
            <EntrySummary entry={entry} />
            <button
              type="button"
              className="text-link entry-toggle"
              aria-expanded={selected === entry.point.id}
              aria-controls={`entry-form-${entry.point.id}`}
              onClick={() => setSelected(selected === entry.point.id ? null : entry.point.id)}
            >
              {selected === entry.point.id
                ? "閉じる"
                : round.completedAt
                  ? "詳細・是正"
                  : "記録・是正"}
              <Icon name={selected === entry.point.id ? "up" : "down"} size={16} />
            </button>
            <div
              id={`entry-form-${entry.point.id}`}
              className="entry-body"
              hidden={selected !== entry.point.id}
            >
              {selected === entry.point.id && (
                <EntryEditor
                  key={revision}
                  entry={entry}
                  round={round}
                  inspectors={inspectors}
                  busy={busy}
                  onRecord={(fields) =>
                    update(
                      (data) =>
                        recordEntry(data, {
                          ...fields,
                          roundId: round.id,
                          pointId: entry.point.id,
                        }),
                      "点検結果を保存しました。",
                    )
                  }
                  onResolve={(by) =>
                    update(
                      (data) =>
                        resolveFinding(data, {
                          roundId: round.id,
                          pointId: entry.point.id,
                          by,
                          now: new Date(),
                        }),
                      "対応済みとして保存しました。",
                    )
                  }
                />
              )}
            </div>
          </li>
        ))}
      </ol>
      {!round.completedAt && (
        <section className="panel completion-panel">
          <div>
            <h2>巡回を完了</h2>
            <p>
              {remaining
                ? `必須ポイントの未入力が${remaining}件あります。`
                : "必須ポイントをすべて記録しました。"}
            </p>
          </div>
          <button
            type="button"
            className="button button-primary"
            disabled={busy || remaining > 0}
            onClick={() =>
              void update(
                (data) => completeRound(data, round.id, new Date()),
                "巡回を完了しました。",
              )
            }
          >
            <Icon name="check" size={18} />
            完了する
          </button>
        </section>
      )}
    </>
  );
}

function EntrySummary({ entry }: { entry: Entry }) {
  const tone =
    entry.status === "normal" ? "green" : entry.status === "abnormal" ? "red" : "neutral";
  return (
    <div className="entry-summary">
      <span className="point-number">{String(entry.point.number).padStart(2, "0")}</span>
      <div>
        <p className="entry-location">{entry.point.location}</p>
        <h2>{entry.point.check}</h2>
        <div className="chip-row">
          <span className={`chip chip-${tone}`}>
            {entry.status ? entryLabels[entry.status] : "未入力"}
          </span>
          {entry.point.importance === "important" && <span className="chip chip-amber">重要</span>}
          {entry.point.required && <span className="chip chip-neutral">必須</span>}
          {entry.finding && (
            <span className={`chip ${entry.finding.resolved ? "chip-green" : "chip-amber"}`}>
              {entry.finding.resolved ? "対応済み" : "是正待ち"}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
