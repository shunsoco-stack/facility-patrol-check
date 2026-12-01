import { localDate, localDateTime, parseLocalDateTime } from "./dates";
import type { Data, Entry, Finding, Point, Round, Route } from "./types";

function invalid(field: string, reason: string): never {
  throw new Error(`${field}${reason}`);
}

function object(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    invalid(field, "の形式が正しくありません。");
  }
  return value as Record<string, unknown>;
}

function array(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) {
    invalid(field, "は一覧で指定してください。");
  }
  return value;
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    invalid(field, "が入力されていません。");
  }
  return value;
}

function unique<T>(values: T[], field: string): void {
  if (new Set(values).size !== values.length) {
    invalid(field, "が重複しています。");
  }
}

function timestamp(value: unknown, field: string, now?: Date): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    invalid(field, "の日時形式が正しくありません。");
  }
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime()) || instant.toISOString() !== value) {
    invalid(field, "の日時が存在しません。");
  }
  if (now && instant > now) {
    invalid(field, "に端末の現在時刻より後の日時が指定されています。");
  }
  return value;
}

function point(value: unknown, field: string): Point {
  const source = object(value, field);
  const { importance, number, required } = source;
  if (typeof number !== "number" || !Number.isSafeInteger(number) || number < 1) {
    invalid(`${field}の番号`, "は1以上の整数で指定してください。");
  }
  if (importance !== "normal" && importance !== "important") {
    invalid(`${field}の重要度`, "は「通常」または「重要」で指定してください。");
  }
  if (typeof required !== "boolean") {
    invalid(`${field}の必須設定`, "の形式が正しくありません。");
  }
  return {
    id: requiredText(source.id, `${field}のID`),
    number,
    location: requiredText(source.location, `${field}の場所`),
    check: requiredText(source.check, `${field}の確認内容`),
    importance,
    required,
  };
}

function route(value: unknown, field: string): Route {
  const source = object(value, field);
  const pointIds = array(source.pointIds, `${field}のポイント一覧`).map((id) =>
    requiredText(id, `${field}のポイントID`),
  );
  if (pointIds.length === 0) {
    invalid(field, "に点検ポイントがありません。");
  }
  unique(pointIds, `${field}の点検ポイント`);
  return {
    id: requiredText(source.id, `${field}のID`),
    name: requiredText(source.name, `${field}の名前`),
    pointIds,
  };
}

function finding(value: unknown, field: string, startedAt: string, now?: Date): Finding {
  const source = object(value, field);
  const due = requiredText(source.due, `${field}の是正期限`);
  if (!parseLocalDateTime(due)) {
    invalid(`${field}の是正期限`, "に存在する日付と時刻を指定してください。");
  }
  if (due < localDateTime(startedAt)) {
    invalid(`${field}の是正期限`, "が巡回の開始時刻より前です。");
  }
  let resolved: Finding["resolved"] = null;
  if (source.resolved !== null) {
    const resolution = object(source.resolved, `${field}の是正記録`);
    const at = timestamp(resolution.at, `${field}の対応日時`, now);
    if (at < startedAt) {
      invalid(`${field}の対応日時`, "が巡回の開始時刻より前です。");
    }
    resolved = { by: requiredText(resolution.by, `${field}の対応者`), at };
  }
  return { description: requiredText(source.description, `${field}の内容`), due, resolved };
}

function entry(value: unknown, field: string, startedAt: string, now?: Date): Entry {
  const source = object(value, field);
  const { status } = source;
  if (status !== null && status !== "normal" && status !== "abnormal" && status !== "excluded") {
    invalid(`${field}の点検結果`, "の形式が正しくありません。");
  }
  if (status !== "abnormal" && source.finding !== null) {
    invalid(field, "に点検結果と一致しない異常記録があります。");
  }
  return {
    point: point(source.point, `${field}の点検ポイント`),
    status,
    finding:
      status === "abnormal" ? finding(source.finding, `${field}の異常`, startedAt, now) : null,
  };
}

function round(value: unknown, field: string, now?: Date): Round {
  const source = object(value, field);
  const startedAt = timestamp(source.startedAt, `${field}の開始日時`, now);
  const completedAt =
    source.completedAt === null ? null : timestamp(source.completedAt, `${field}の完了日時`, now);
  if (completedAt && completedAt < startedAt) {
    invalid(`${field}の完了日時`, "が巡回の開始時刻より前です。");
  }
  const entries = array(source.entries, `${field}の点検結果一覧`).map((item, index) =>
    entry(item, `${field}の点検結果 ${index + 1}件目`, startedAt, now),
  );
  if (entries.length === 0) {
    invalid(field, "に点検結果がありません。");
  }
  unique(
    entries.map(({ point: item }) => item.id),
    `${field}の点検ポイント`,
  );
  unique(
    entries.map(({ point: item }) => item.number),
    `${field}の点検番号`,
  );
  if (completedAt && entries.some((item) => item.point.required && item.status === null)) {
    invalid(field, "は完了済みですが、未入力の必須ポイントが残っています。");
  }
  return {
    id: requiredText(source.id, `${field}のID`),
    routeId: requiredText(source.routeId, `${field}の順路ID`),
    routeName: requiredText(source.routeName, `${field}の順路名`),
    inspector: requiredText(source.inspector, `${field}の担当者`),
    startedAt,
    completedAt,
    entries,
  };
}

export function validateData(value: unknown, now?: Date): Data {
  const source = object(value, "データ");
  if (source.version !== 1) {
    invalid("データ形式のバージョン", "に対応していません。");
  }
  const inspectors = array(source.inspectors, "担当者一覧").map((item) =>
    requiredText(item, "担当者名"),
  );
  if (inspectors.length === 0) {
    invalid("担当者一覧", "に担当者が登録されていません。");
  }
  const points = array(source.points, "点検ポイント一覧").map((item, index) =>
    point(item, `点検ポイント ${index + 1}件目`),
  );
  const routes = array(source.routes, "順路一覧").map((item, index) =>
    route(item, `順路 ${index + 1}件目`),
  );
  const rounds = array(source.rounds, "巡回記録一覧").map((item, index) =>
    round(item, `巡回記録 ${index + 1}件目`, now),
  );

  const pointIds = points.map(({ id }) => id);
  const routeIds = routes.map(({ id }) => id);
  const activeRounds = rounds.filter(({ completedAt }) => completedAt === null);
  unique(inspectors, "担当者名");
  unique(pointIds, "点検ポイントのID");
  unique(
    points.map(({ number }) => number),
    "点検番号",
  );
  unique(routeIds, "順路のID");
  unique(
    rounds.map(({ id }) => id),
    "巡回記録のID",
  );
  unique(
    activeRounds.map(({ routeId }) => routeId),
    "未完了の巡回の順路",
  );

  const knownPoints = new Set(pointIds);
  const knownRoutes = new Set(routeIds);
  for (const item of routes) {
    if (item.pointIds.some((id) => !knownPoints.has(id))) {
      invalid(`順路「${item.name}」`, "に登録されていない点検ポイントがあります。");
    }
  }
  for (const item of activeRounds) {
    if (!knownRoutes.has(item.routeId)) {
      invalid(`未完了の巡回「${item.routeName}」`, "の順路が登録されていません。");
    }
    if (item.entries.some(({ point: snapshot }) => !knownPoints.has(snapshot.id))) {
      invalid(`未完了の巡回「${item.routeName}」`, "に登録されていない点検ポイントがあります。");
    }
  }

  return {
    version: 1,
    facility: requiredText(source.facility, "事業所名"),
    inspectors,
    points,
    routes,
    rounds,
  };
}

export function parseBackup(text: string, now?: Date): Data {
  if (text.trim() === "") {
    throw new Error("ファイルにデータが入っていません。書き出したJSONファイルを選んでください。");
  }
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("JSONを読み取れません。書き出したJSONファイルを選んでください。");
  }
  return validateData(value, now);
}

export function serializeBackup(data: Data): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

export function backupFilename(now: Date): string {
  return `facility-patrol-check-backup-${localDate(now)}.json`;
}
