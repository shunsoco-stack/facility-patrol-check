import { localDate, localDateTime, parseLocalDateTime } from "./dates";
import type { Data, Entry, EntryStatus, Round } from "./types";

type StartRoundInput = { id: string; routeId: string; inspector: string; now: Date };

type RecordEntryInput = {
  roundId: string;
  pointId: string;
  status: EntryStatus;
  description?: string;
  due?: string;
  confirmExclusion?: boolean;
};

export type RoundFilters = {
  date?: string;
  from?: string;
  to?: string;
  routeId?: string;
  inspector?: string;
  status?: "all" | "active" | "complete";
  abnormal?: "all" | "yes" | "no";
};

export function startRound(data: Data, input: StartRoundInput): Data {
  const route = data.routes.find((route) => route.id === input.routeId);
  if (!route) throw new Error("開始する巡回の順路を選択してください。");
  if (!data.inspectors.includes(input.inspector))
    throw new Error("巡回の担当者を選択してください。");
  if (data.rounds.some((round) => round.routeId === route.id && !round.completedAt)) {
    throw new Error(
      `「${route.name}」には未完了の巡回があります。先にその巡回を完了してください。`,
    );
  }
  if (!input.id.trim() || data.rounds.some((round) => round.id === input.id)) {
    throw new Error("巡回を識別する番号を作成できませんでした。もう一度開始してください。");
  }
  if (!route.pointIds.length)
    throw new Error("順路に点検ポイントを追加してから巡回を開始してください。");

  const entries = route.pointIds.map((id): Entry => {
    const point = data.points.find((point) => point.id === id);
    if (!point) throw new Error("順路に見つからない点検ポイントが含まれています。");
    return { point: { ...point }, status: null, finding: null };
  });

  const round: Round = {
    id: input.id,
    routeId: route.id,
    routeName: route.name,
    inspector: input.inspector,
    startedAt: input.now.toISOString(),
    completedAt: null,
    entries,
  };
  return { ...data, rounds: [round, ...data.rounds] };
}

export function requiresExclusionConfirmation(entry: Entry, status: EntryStatus): boolean {
  return (
    entry.point.importance === "important" && entry.status === "abnormal" && status === "excluded"
  );
}

export function recordEntry(data: Data, input: RecordEntryInput): Data {
  const round = data.rounds.find((round) => round.id === input.roundId);
  if (!round) throw new Error("記録先の巡回が見つかりません。");
  if (round.completedAt) throw new Error("完了した巡回の点検結果は変更できません。");
  const entry = round.entries.find((entry) => entry.point.id === input.pointId);
  if (!entry) throw new Error("この巡回に含まれる点検ポイントを選択してください。");

  const { status } = input;
  if (status !== "normal" && status !== "abnormal" && status !== "excluded") {
    throw new Error("点検結果を選択してください。");
  }
  if (requiresExclusionConfirmation(entry, status) && !input.confirmExclusion) {
    throw new Error("重要ポイントの異常を対象外にするには確認が必要です。");
  }

  let finding: Entry["finding"] = null;
  if (status === "abnormal") {
    const description = input.description?.trim() ?? "";
    if (!description) throw new Error("異常の内容を入力してください。");
    const due = input.due ?? "";
    if (!parseLocalDateTime(due)) throw new Error("是正期限の日付と時刻を入力してください。");
    if (due < localDateTime(round.startedAt)) {
      throw new Error("是正期限には巡回開始と同じ時刻か、それより後の日時を指定してください。");
    }

    finding = { description, due, resolved: entry.finding?.resolved ?? null };
  }

  const updated = { ...entry, status, finding };
  const entries = round.entries.map((candidate) => (candidate === entry ? updated : candidate));
  return {
    ...data,
    rounds: data.rounds.map((candidate) =>
      candidate === round ? { ...round, entries } : candidate,
    ),
  };
}

export function completeRound(data: Data, roundId: string, now: Date): Data {
  const round = data.rounds.find((round) => round.id === roundId);
  if (!round) throw new Error("完了する巡回が見つかりません。");
  if (round.completedAt) throw new Error("この巡回は既に完了しています。");

  const missing = round.entries.filter((entry) => entry.point.required && entry.status === null);
  if (missing.length) {
    const first = missing[0].point;
    throw new Error(
      `必須ポイントが ${missing.length} 件未入力です。${first.number}番「${first.check}」から記録してください。`,
    );
  }

  const completedAt = now.toISOString();
  if (completedAt < round.startedAt) {
    throw new Error("現在時刻が巡回開始より前です。端末の日付と時刻を確認してください。");
  }
  return {
    ...data,
    rounds: data.rounds.map((candidate) =>
      candidate === round ? { ...round, completedAt } : candidate,
    ),
  };
}

export function filterRounds(data: Data, filters: RoundFilters): Round[] {
  return data.rounds
    .filter((round) => {
      const date = localDate(round.startedAt);
      if (filters.date && date !== filters.date) return false;
      if (filters.from && date < filters.from) return false;
      if (filters.to && date > filters.to) return false;
      if (filters.routeId && round.routeId !== filters.routeId) return false;
      if (filters.inspector && round.inspector !== filters.inspector) return false;
      if (filters.status === "active" && round.completedAt) return false;
      if (filters.status === "complete" && !round.completedAt) return false;

      const hasAbnormal = round.entries.some((entry) => entry.status === "abnormal");
      if (filters.abnormal === "yes" && !hasAbnormal) return false;
      if (filters.abnormal === "no" && hasAbnormal) return false;
      return true;
    })
    .sort((first, second) => second.startedAt.localeCompare(first.startedAt));
}
