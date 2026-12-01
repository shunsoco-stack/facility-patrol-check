"use client";

import { localDate, localTime } from "@/lib/dates";
import { getOverview, isOverdue } from "@/lib/findings";
import type { FindingItem } from "@/lib/findings";
import type { Data } from "@/lib/types";
import { Icon } from "./icons";
import type { IconName } from "./icons";
import { DataScreen } from "./patrol-provider";
import { DocumentLink, EmptyState, PageHeading, PanelHeading, roundHref } from "./ui";

export function Dashboard() {
  return <DataScreen>{(data, now) => <DashboardContent data={data} now={now} />}</DataScreen>;
}

function DashboardContent({ data, now }: { data: Data; now: Date }) {
  const { todayActive, important, open, overdue } = getOverview(data, now);
  const summary: { label: string; count: number; icon: IconName; tone: string; href: string }[] = [
    {
      label: "今日の未完了",
      count: todayActive.length,
      icon: "clock",
      tone: "green",
      href: "#today-rounds",
    },
    {
      label: "重要ポイントの異常",
      count: important.length,
      icon: "flag",
      tone: "red",
      href: "#important-findings",
    },
    { label: "是正待ち", count: open.length, icon: "tool", tone: "amber", href: "#open-findings" },
    {
      label: "期限超過",
      count: overdue.length,
      icon: "warning",
      tone: "red",
      href: overdue.length ? "#overdue-findings" : "#open-findings",
    },
  ];

  return (
    <>
      <div className="dashboard-heading">
        <PageHeading
          title="今見るべきこと"
          description="巡回の進捗と、対応が必要な異常を確認できます。"
        />
        <time className="date-tag" dateTime={localDate(now)}>
          <Icon name="calendar" size={17} />
          {localDate(now)} <span>日本時間</span>
        </time>
      </div>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-content">
          <div className="hero-location">
            <Icon name="pin" size={16} />
            {data.facility}
          </div>
          <h2 id="hero-title">
            順路に沿って
            <br />
            事務所をチェック。
          </h2>
          <DocumentLink href="/rounds/new" className="button hero-button">
            <Icon name="plus" size={19} />
            巡回を開始
          </DocumentLink>
        </div>
        <div className="hero-plan" aria-hidden="true">
          <div className="plan-sheet">
            <div className="plan-room plan-room-a"></div>
            <div className="plan-room plan-room-b"></div>
            <div className="plan-room plan-room-c"></div>
            <div className="plan-room plan-room-d"></div>
            <div className="plan-route">
              <i></i>
              <i></i>
              <i></i>
              <i></i>
            </div>
            <div className="plan-mark">
              <Icon name="check" size={23} />
            </div>
          </div>
        </div>
      </section>
      <div className="stats-grid" aria-label="巡回の状況">
        {summary.map(({ label, count, icon, tone, href }) => (
          <a key={label} className="stat-card" href={href}>
            <span className={`tile-icon tone-${tone}`}>
              <Icon name={icon} size={18} />
            </span>
            <span className="stat-label">{label}</span>
            <span className="stat-line">
              <strong>{count}</strong>
              <span>件</span>
              <Icon name="arrow" size={17} />
            </span>
          </a>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel" id="today-rounds">
          <PanelHeading
            title="今日の巡回"
            action={
              <DocumentLink className="text-link" href="/rounds">
                巡回一覧
                <Icon name="arrow" size={16} />
              </DocumentLink>
            }
          />
          {todayActive.length === 0 ? (
            <EmptyState>今日の未完了の巡回はありません。</EmptyState>
          ) : (
            <ul className="dashboard-list">
              {todayActive.map((round) => {
                const recorded = round.entries.filter((entry) => entry.status !== null).length;
                return (
                  <li key={round.id} className="round-summary">
                    <div className="summary-top">
                      <strong>{round.routeName}</strong>
                      <span className="chip chip-green">巡回中</span>
                    </div>
                    <p>
                      {round.inspector} · {localTime(round.startedAt)} 開始
                    </p>
                    <div className="progress-line">
                      <progress
                        aria-label={`${round.routeName}の記録済みポイント`}
                        max={round.entries.length}
                        value={recorded}
                      />
                      <span>
                        {recorded} / {round.entries.length}
                      </span>
                    </div>
                    <DocumentLink className="text-link" href={roundHref(round.id)}>
                      巡回を続ける
                      <Icon name="arrow" size={16} />
                    </DocumentLink>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <section className="panel" id="important-findings">
          <PanelHeading title="重要ポイントの異常" />
          <FindingRows items={important} now={now} empty="重要ポイントの是正待ちはありません。" />
        </section>
      </div>
      <section className="panel" id="open-findings">
        <PanelHeading title="是正が残っている異常" />
        {overdue.length > 0 && (
          <div id="overdue-findings" className="finding-group">
            <h3>
              <Icon name="warning" size={16} />
              期限超過
            </h3>
            <FindingRows items={overdue} now={now} />
          </div>
        )}
        <FindingRows
          items={open.filter(({ finding }) => !isOverdue(finding, now))}
          now={now}
          empty={overdue.length ? undefined : "是正が残っている異常はありません。"}
        />
      </section>
    </>
  );
}

function FindingRows({ items, now, empty }: { items: FindingItem[]; now: Date; empty?: string }) {
  if (!items.length) return empty ? <EmptyState>{empty}</EmptyState> : null;
  return (
    <ul className="dashboard-list">
      {items.map(({ round, entry, finding }) => (
        <li className="finding-row" key={`${round.id}-${entry.point.id}`}>
          <div className={`tile-icon ${isOverdue(finding, now) ? "tone-red" : "tone-amber"}`}>
            <Icon name={isOverdue(finding, now) ? "warning" : "flag"} size={18} />
          </div>
          <div className="finding-copy">
            <strong>{entry.point.check}</strong>
            <p>{finding.description}</p>
            <small>
              {entry.point.location} · 期限 {finding.due.replace("T", " ")}
            </small>
          </div>
          <DocumentLink
            className="icon-link"
            aria-label={`${entry.point.check}の記録を開く（${round.routeName}、${localDate(round.startedAt)}）`}
            href={roundHref(round.id, entry.point.id)}
          >
            <Icon name="arrow" size={18} />
          </DocumentLink>
        </li>
      ))}
    </ul>
  );
}
