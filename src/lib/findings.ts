import { localDate, localDateTime } from "./dates";
import { filterRounds } from "./rounds";
import type { Data, Entry, Finding, Round } from "./types";

type ResolveFindingInput = { roundId: string; pointId: string; by: string; now: Date };

export type FindingItem = { round: Round; entry: Entry; finding: Finding };

export function resolveFinding(data: Data, input: ResolveFindingInput): Data {
  const round = data.rounds.find((round) => round.id === input.roundId);
  const entry = round?.entries.find((entry) => entry.point.id === input.pointId);
  if (!round || !entry?.finding) throw new Error("対応を記録する異常が見つかりません。");
  if (entry.finding.resolved) throw new Error("この異常には既に対応済みの記録があります。");
  const by = input.by.trim();
  if (!data.inspectors.includes(by)) throw new Error("是正に対応した担当者を選択してください。");
  const at = input.now.toISOString();
  if (at < round.startedAt) {
    throw new Error("現在時刻が巡回開始より前です。端末の日付と時刻を確認してください。");
  }

  const finding = { ...entry.finding, resolved: { at, by } };
  const entries = round.entries.map((candidate) =>
    candidate === entry ? { ...entry, finding } : candidate,
  );
  return {
    ...data,
    rounds: data.rounds.map((candidate) =>
      candidate === round ? { ...round, entries } : candidate,
    ),
  };
}

export function isOverdue(finding: Finding, now: Date): boolean {
  return finding.resolved === null && finding.due < localDateTime(now);
}

export function listFindings(data: Data): FindingItem[] {
  return filterRounds(data, {}).flatMap((round) =>
    round.entries.flatMap((entry) =>
      entry.finding ? [{ round, entry, finding: entry.finding }] : [],
    ),
  );
}

export function getOverview(data: Data, now: Date) {
  const todayActive = filterRounds(data, { date: localDate(now), status: "active" });
  const open = listFindings(data)
    .filter(({ finding }) => !finding.resolved)
    .sort((first, second) => {
      const deadlineOrder =
        Number(isOverdue(second.finding, now)) - Number(isOverdue(first.finding, now));
      const importanceOrder =
        Number(second.entry.point.importance === "important") -
        Number(first.entry.point.importance === "important");
      return (
        deadlineOrder || importanceOrder || first.finding.due.localeCompare(second.finding.due)
      );
    });

  return {
    todayActive,
    important: open.filter(({ entry }) => entry.point.importance === "important"),
    open,
    overdue: open.filter(({ finding }) => isOverdue(finding, now)),
  };
}
