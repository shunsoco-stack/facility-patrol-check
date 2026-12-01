"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { startRound } from "@/lib/rounds";
import type { Data } from "@/lib/types";
import { useBrowserPath } from "./app-frame";
import { Icon } from "./icons";
import { DataScreen, usePatrol } from "./patrol-provider";
import { RoundRecord } from "./round-record";
import { DocumentLink, EmptyState, errorMessage, Notice, PageHeading, roundHref } from "./ui";

function routeRoundId(path: string) {
  const match = /^\/rounds\/([^/]+)\/?$/.exec(path);
  if (!match || match[1] === "new") return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function RoundScreen({ roundId }: { roundId?: string }) {
  const path = useBrowserPath();
  const id = roundId ?? routeRoundId(path);

  return (
    <DataScreen>
      {(data) => {
        if (!id) return <StartForm data={data} />;
        const round = data.rounds.find((item) => item.id === id);
        return round ? (
          <RoundRecord key={id} latestRound={round} inspectors={data.inspectors} />
        ) : (
          <>
            <PageHeading title="巡回記録が見つかりません" />
            <Notice>指定された巡回は、この端末の保存データにありません。</Notice>
            <DocumentLink className="text-link" href="/rounds">
              <Icon name="back" size={16} />
              巡回・履歴へ戻る
            </DocumentLink>
          </>
        );
      }}
    </DataScreen>
  );
}

function StartForm({ data }: { data: Data }) {
  const [routeId, setRouteId] = useState("");
  const [inspector, setInspector] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { save } = usePatrol();
  const active = data.rounds.filter((round) => round.completedAt === null);
  const selectedRoute = data.routes.find((route) => route.id === routeId);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const id = crypto.randomUUID();
      await save((latest) => startRound(latest, { id, routeId, inspector, now: new Date() }));
      window.location.assign(roundHref(id));
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeading
        title="新規巡回"
        description="順路と担当者を選ぶと、点検ポイントが順番に表示されます。"
      >
        <DocumentLink href="/rounds" className="text-link breadcrumb">
          <Icon name="back" size={16} />
          巡回・履歴
        </DocumentLink>
      </PageHeading>
      <section className="panel form-panel" aria-labelledby="setup-title">
        <h2 id="setup-title">巡回を開始</h2>
        {data.routes.length === 0 ? (
          <EmptyState>点検マスタで順路を追加してください。</EmptyState>
        ) : (
          <form className="form-stack" onSubmit={submit}>
            <label className="field">
              順路
              <select required value={routeId} onChange={(event) => setRouteId(event.target.value)}>
                <option value="">順路を選択</option>
                {data.routes.map((route) => (
                  <option key={route.id} value={route.id}>
                    {route.name}
                    {active.some((round) => round.routeId === route.id) ? "（巡回中）" : ""}
                  </option>
                ))}
              </select>
            </label>
            {selectedRoute && (
              <p className="field-help">点検ポイント {selectedRoute.pointIds.length}件</p>
            )}
            <label className="field">
              担当者
              <select
                required
                value={inspector}
                onChange={(event) => setInspector(event.target.value)}
              >
                <option value="">担当者を選択</option>
                {data.inspectors.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            {error && <Notice>{error}</Notice>}
            <div className="button-row">
              <button className="button button-primary" type="submit" disabled={busy}>
                <Icon name="plus" size={18} />
                巡回を開始
              </button>
            </div>
          </form>
        )}
      </section>
      {active.length > 0 && (
        <section className="panel form-panel">
          <h2>続けられる巡回</h2>
          <ul className="line-list">
            {active.map((round) => (
              <li key={round.id}>
                <DocumentLink href={roundHref(round.id)} className="text-link">
                  {round.routeName} · {round.inspector}
                  <Icon name="arrow" size={16} />
                </DocumentLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
