"use client";

import { useState } from "react";
import { localDate, localTime } from "@/lib/dates";
import { filterRounds } from "@/lib/rounds";
import type { RoundFilters } from "@/lib/rounds";
import type { Data } from "@/lib/types";
import { Icon } from "./icons";
import { DataScreen } from "./patrol-provider";
import { DocumentLink, EmptyState, PageHeading, PanelHeading, roundHref } from "./ui";

export function RoundHistory() {
  return (
    <>
      <PageHeading
        title="巡回・履歴"
        description="巡回中の記録と、これまでの点検結果を確認できます。"
        action={
          <DocumentLink className="button button-primary" href="/rounds/new">
            <Icon name="plus" size={19} />
            新規巡回
          </DocumentLink>
        }
      />
      <DataScreen>{(data) => <HistoryList data={data} />}</DataScreen>
    </>
  );
}

function HistoryList({ data }: { data: Data }) {
  const [filters, setFilters] = useState<RoundFilters>({});
  const rounds = filterRounds(data, filters);
  const routeOptions = new Map(data.routes.map((route) => [route.id, route.name]));
  for (const round of data.rounds) {
    if (!routeOptions.has(round.routeId)) routeOptions.set(round.routeId, round.routeName);
  }

  function change<K extends keyof RoundFilters>(key: K, value: RoundFilters[K]) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  return (
    <>
      <section className="panel">
        <PanelHeading
          title="絞り込み"
          action={
            <button type="button" className="text-link" onClick={() => setFilters({})}>
              クリア
            </button>
          }
        />
        <div className="filter-grid">
          <label className="field">
            開始日
            <input
              type="date"
              value={filters.date ?? ""}
              onChange={(event) => change("date", event.target.value)}
            />
          </label>
          <label className="field">
            順路
            <select
              value={filters.routeId ?? ""}
              onChange={(event) => change("routeId", event.target.value)}
            >
              <option value="">すべて</option>
              {Array.from(routeOptions, ([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            担当者
            <select
              value={filters.inspector ?? ""}
              onChange={(event) => change("inspector", event.target.value)}
            >
              <option value="">すべて</option>
              {Array.from(
                new Set([...data.inspectors, ...data.rounds.map((round) => round.inspector)]),
              ).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label className="field">
            巡回の状態
            <select
              value={filters.status ?? "all"}
              onChange={(event) => change("status", event.target.value as RoundFilters["status"])}
            >
              <option value="all">すべて</option>
              <option value="active">巡回中</option>
              <option value="complete">完了</option>
            </select>
          </label>
          <label className="field">
            異常
            <select
              value={filters.abnormal ?? "all"}
              onChange={(event) =>
                change("abnormal", event.target.value as RoundFilters["abnormal"])
              }
            >
              <option value="all">すべて</option>
              <option value="yes">異常あり</option>
              <option value="no">異常なし</option>
            </select>
          </label>
        </div>
      </section>
      <section className="panel">
        <PanelHeading title="巡回記録">
          <p className="result-count" role="status">
            {rounds.length}件
          </p>
        </PanelHeading>
        {rounds.length === 0 ? (
          <EmptyState>条件に合う巡回記録はありません。</EmptyState>
        ) : (
          <div className="table-scroll" tabIndex={0} role="region" aria-label="巡回記録の表">
            <table>
              <thead>
                <tr>
                  <th scope="col">開始日時</th>
                  <th scope="col">順路</th>
                  <th scope="col">担当者</th>
                  <th scope="col">状態</th>
                  <th scope="col">異常</th>
                  <th scope="col">記録</th>
                </tr>
              </thead>
              <tbody>
                {rounds.map((round) => {
                  const abnormal = round.entries.filter(
                    (entry) => entry.status === "abnormal",
                  ).length;
                  return (
                    <tr key={round.id}>
                      <td>
                        <time dateTime={round.startedAt}>
                          {localDate(round.startedAt)}
                          <br />
                          {localTime(round.startedAt)}
                        </time>
                      </td>
                      <th scope="row">{round.routeName}</th>
                      <td>{round.inspector}</td>
                      <td>
                        <span
                          className={`chip ${round.completedAt ? "chip-neutral" : "chip-green"}`}
                        >
                          {round.completedAt ? "完了" : "巡回中"}
                        </span>
                      </td>
                      <td>
                        <span className={abnormal ? "error-text" : ""}>{abnormal}件</span>
                      </td>
                      <td>
                        <DocumentLink
                          className="text-link"
                          href={roundHref(round.id)}
                          aria-label={`${round.routeName}（${localDate(round.startedAt)} ${localTime(round.startedAt)}）の記録`}
                        >
                          開く
                          <Icon name="arrow" size={15} />
                        </DocumentLink>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
