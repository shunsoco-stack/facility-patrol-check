import { localDate, localTime } from "./dates";
import type { Entry, Round } from "./types";

const heading = [
  "巡回日",
  "開始時刻",
  "完了日",
  "完了時刻",
  "順路",
  "担当者",
  "巡回状態",
  "点検番号",
  "場所",
  "確認内容",
  "重要度",
  "必須",
  "点検結果",
  "異常内容",
  "是正期限（日付）",
  "是正期限（時刻）",
  "是正状況",
  "対応者",
  "対応日",
  "対応時刻",
];

const statuses = { normal: "異常なし", abnormal: "異常あり", excluded: "対象外" };
const formulaPrefix = /^[\s\u200B-\u200F\u202A-\u202E\u2060-\u206F]*[=+\-@＝＋－＠]/;

export function csvCell(value: string | number): string {
  const original = String(value);
  const first = original.charCodeAt(0);
  const safe =
    first < 32 || first === 127 || formulaPrefix.test(original) ? `'${original}` : original;
  return `"${safe.replaceAll('"', '""')}"`;
}

function row(round: Round, entry: Entry): (string | number)[] {
  const { completedAt, startedAt } = round;
  const { finding, point, status } = entry;
  const resolution = finding?.resolved;
  const [dueDate = "", dueTime = ""] = finding?.due.split("T") ?? [];
  return [
    localDate(startedAt),
    localTime(startedAt),
    completedAt ? localDate(completedAt) : "",
    completedAt ? localTime(completedAt) : "",
    round.routeName,
    round.inspector,
    completedAt ? "完了" : "巡回中",
    point.number,
    point.location,
    point.check,
    point.importance === "important" ? "重要" : "通常",
    point.required ? "必須" : "任意",
    status ? statuses[status] : "未入力",
    finding?.description ?? "",
    dueDate,
    dueTime,
    finding && (resolution ? "対応済み" : "未対応"),
    resolution?.by ?? "",
    resolution ? localDate(resolution.at) : "",
    resolution ? localTime(resolution.at) : "",
  ].map((value) => value ?? "");
}

export function createCsv(rounds: Round[]): string {
  const rows = [
    heading,
    ...rounds.flatMap((round) => round.entries.map((entry) => row(round, entry))),
  ];
  return `\uFEFF${rows.map((values) => values.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export function csvFilename(now: Date): string {
  return `facility-patrol-check-${localDate(now)}.csv`;
}
