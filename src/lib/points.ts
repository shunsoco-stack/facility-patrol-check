import type { Data, Point, Route } from "./types";

export function savePoint(data: Data, point: Point): Data {
  if (!point.id.trim()) throw new Error("点検ポイントの識別子がありません。");
  if (!Number.isSafeInteger(point.number) || point.number < 1) {
    throw new Error("ポイント番号は1以上の整数で入力してください。");
  }
  if (
    data.points.some((existing) => existing.number === point.number && existing.id !== point.id)
  ) {
    throw new Error(
      `ポイント番号 ${point.number} は既に使われています。別の番号を入力してください。`,
    );
  }

  const location = point.location.trim();
  const check = point.check.trim();
  if (!location) throw new Error("点検ポイントの場所を入力してください。");
  if (!check) throw new Error("点検ポイントで確認することを入力してください。");
  if (point.importance !== "normal" && point.importance !== "important") {
    throw new Error("点検ポイントの重要度を選択してください。");
  }
  if (typeof point.required !== "boolean") throw new Error("点検ポイントの必須設定が無効です。");

  const updated = { ...point, location, check };
  const points = data.points.some((existing) => existing.id === point.id)
    ? data.points.map((existing) => (existing.id === point.id ? updated : existing))
    : [...data.points, updated];
  return { ...data, points: points.sort((first, second) => first.number - second.number) };
}

export function deletePoint(data: Data, id: string): Data {
  if (!data.points.some((point) => point.id === id)) {
    throw new Error("削除する点検ポイントが見つかりません。");
  }

  const active = data.rounds.find(
    (round) => !round.completedAt && round.entries.some((entry) => entry.point.id === id),
  );
  if (active) {
    throw new Error(`「${active.routeName}」の未完了の巡回で使われているため、削除できません。`);
  }

  const route = data.routes.find(
    (route) => route.pointIds.length === 1 && route.pointIds[0] === id,
  );
  if (route) {
    throw new Error(`「${route.name}」に別の点検ポイントを追加してから削除してください。`);
  }

  return {
    ...data,
    points: data.points.filter((point) => point.id !== id),
    routes: data.routes.map((route) => ({
      ...route,
      pointIds: route.pointIds.filter((pointId) => pointId !== id),
    })),
  };
}

export function saveRoute(data: Data, route: Route): Data {
  const name = route.name.trim();
  if (!route.id.trim()) throw new Error("順路の識別子がありません。");
  if (!name) throw new Error("順路名を入力してください。");
  if (!route.pointIds.length) throw new Error("順路に点検ポイントを1つ以上追加してください。");
  if (new Set(route.pointIds).size !== route.pointIds.length) {
    throw new Error("同じ点検ポイントを順路に2回追加することはできません。");
  }
  if (route.pointIds.some((id) => !data.points.some((point) => point.id === id))) {
    throw new Error("順路に見つからない点検ポイントが含まれています。");
  }

  const updated = { ...route, name, pointIds: [...route.pointIds] };
  const routes = data.routes.some((existing) => existing.id === route.id)
    ? data.routes.map((existing) => (existing.id === route.id ? updated : existing))
    : [...data.routes, updated];
  return { ...data, routes };
}

export function deleteRoute(data: Data, id: string): Data {
  if (!data.routes.some((route) => route.id === id))
    throw new Error("削除する順路が見つかりません。");
  if (data.rounds.some((round) => round.routeId === id && !round.completedAt)) {
    throw new Error("この順路の未完了の巡回を完了してから順路を削除してください。");
  }
  return { ...data, routes: data.routes.filter((route) => route.id !== id) };
}
