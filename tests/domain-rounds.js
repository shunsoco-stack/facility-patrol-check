const assert = require("node:assert/strict");
const { test } = require("node:test");
const { listFindings, resolveFinding } = require("../src/lib/findings.ts");
const { savePoint, saveRoute } = require("../src/lib/points.ts");
const {
  completeRound,
  recordEntry,
  requiresExclusionConfirmation,
  startRound,
} = require("../src/lib/rounds.ts");
const {
  now,
  roundInput,
  recordInput,
  findingInput,
  resolutionInput,
  fixture,
  activeRound,
  withFinding,
} = require("./domain-fixture.js");

function registerRoundTests() {
  test("選んだ順路どおりのポイントで巡回を開始する", () => {
    const data = activeRound();
    assert.equal(data.rounds[0].startedAt, now.toISOString());
    assert.deepEqual(
      data.rounds[0].entries.map(({ point, status }) => [point.id, status]),
      [
        ["exit", null],
        ["light", null],
      ],
    );
  });
  test("同じ順路に未完了の巡回があれば、担当や日付が違っても開始を拒否する", () => {
    assert.throws(
      () =>
        startRound(activeRound(), {
          ...roundInput,
          id: "another",
          inspector: "当直担当",
          now: new Date("2026-12-01T10:00:00Z"),
        }),
      /「退館前」には未完了の巡回/,
    );
  });
  test("異なる順路なら同時に巡回を開始できる", () => {
    assert.equal(
      startRound(activeRound(), { ...roundInput, id: "second", routeId: "morning" }).rounds.length,
      2,
    );
  });
  test("完了済みの順路はもう一度巡回できる", () => {
    const completed = completeRound(recordEntry(activeRound(), recordInput), "first", now);
    assert.equal(startRound(completed, { ...roundInput, id: "another" }).rounds.length, 2);
  });
  test("巡回識別子の重複を拒否する", () => {
    assert.throws(
      () => startRound(activeRound(), { ...roundInput, routeId: "morning" }),
      /識別する番号/,
    );
  });
  test("存在しない順路の開始を拒否する", () => {
    assert.throws(() => startRound(fixture(), { ...roundInput, routeId: "missing" }), /順路を選択/);
  });
  test("登録していない担当者での開始を拒否する", () => {
    assert.throws(
      () => startRound(fixture(), { ...roundInput, inspector: "未登録" }),
      /担当者を選択/,
    );
  });
  test("マスタを編集しても巡回開始時の順路、重要度、場所を保つ", () => {
    const data = activeRound();
    const updatedPoint = savePoint(data, {
      ...data.points[0],
      importance: "normal",
      location: "2階",
    });
    const updatedRoute = saveRoute(updatedPoint, {
      id: "evening",
      name: "更新後",
      pointIds: ["light"],
    });
    assert.equal(updatedRoute.rounds[0].routeName, "退館前");
    assert.equal(updatedRoute.rounds[0].entries[0].point.importance, "important");
    assert.equal(updatedRoute.rounds[0].entries[0].point.location, "1階");
  });
  test("必須が未入力の巡回の完了を拒否し、最初のポイントを伝える", () => {
    assert.throws(() => completeRound(activeRound(), "first", now), /1 件未入力.*101番「非常口」/);
  });
  test("任意のポイントが未入力の巡回は完了できる", () => {
    const data = completeRound(recordEntry(activeRound(), recordInput), "first", now);
    assert.equal(data.rounds[0].completedAt, now.toISOString());
    assert.equal(data.rounds[0].entries[1].status, null);
  });
  test("対象外は点検結果として完了判定に使う", () => {
    const data = recordEntry(activeRound(), { ...recordInput, status: "excluded" });
    assert.ok(completeRound(data, "first", now).rounds[0].completedAt);
  });
  test("開始前の時点での完了を拒否する", () => {
    const data = recordEntry(activeRound(), recordInput);
    assert.throws(
      () => completeRound(data, "first", new Date(now.getTime() - 60_000)),
      /巡回開始より前/,
    );
  });
  test("完了後の点検結果の編集を拒否する", () => {
    const completed = completeRound(recordEntry(activeRound(), recordInput), "first", now);
    assert.throws(() => recordEntry(completed, findingInput), /完了した巡回/);
  });
  test("完了済み巡回の再完了を拒否する", () => {
    const completed = completeRound(recordEntry(activeRound(), recordInput), "first", now);
    assert.throws(() => completeRound(completed, "first", now), /既に完了/);
  });
  test("巡回に含まれないポイントは記録できない", () => {
    assert.throws(
      () => recordEntry(activeRound(), { ...recordInput, pointId: "missing" }),
      /この巡回に含まれる/,
    );
  });
  test("認識しない点検結果を拒否する", () => {
    assert.throws(
      () => recordEntry(activeRound(), { ...recordInput, status: null }),
      /点検結果を選択/,
    );
  });
  test("重要ポイントの異常を対象外にするときだけ確認が必要になる", () => {
    const entry = withFinding().rounds[0].entries[0];
    assert.equal(requiresExclusionConfirmation(entry, "excluded"), true);
    assert.equal(requiresExclusionConfirmation(entry, "normal"), false);
    assert.equal(requiresExclusionConfirmation({ ...entry, status: null }, "excluded"), false);
    assert.equal(
      requiresExclusionConfirmation(
        { ...entry, point: { ...entry.point, importance: "normal" } },
        "excluded",
      ),
      false,
    );
  });
  test("重要ポイントの異常を確認せずに対象外にすると拒否する", () => {
    assert.throws(
      () => recordEntry(withFinding(), { ...recordInput, status: "excluded" }),
      /確認が必要/,
    );
  });
  test("確認したうえで対象外にすると以前の異常は一覧から消える", () => {
    const data = recordEntry(withFinding(), {
      ...recordInput,
      status: "excluded",
      confirmExclusion: true,
    });
    assert.equal(data.rounds[0].entries[0].status, "excluded");
    assert.equal(data.rounds[0].entries[0].finding, null);
    assert.deepEqual(listFindings(data), []);
  });
  for (const [changes, message] of [
    [{ description: " " }, /異常の内容/],
    [{ due: "" }, /是正期限の日付と時刻/],
    [{ due: "2026-11-31T18:00" }, /是正期限の日付と時刻/],
    [{ due: "2026-11-30T15:49" }, /巡回開始と同じ時刻か/],
  ]) {
    test(`不正な異常記録を拒否する ${JSON.stringify(changes)}`, () => {
      assert.throws(() => recordEntry(activeRound(), { ...findingInput, ...changes }), message);
    });
  }
  test("巡回開始と同じ分の是正期限を指定できる", () => {
    const data = recordEntry(activeRound(), { ...findingInput, due: "2026-11-30T15:50" });
    assert.equal(data.rounds[0].entries[0].finding.due, "2026-11-30T15:50");
  });
  test("同じポイントで連続して異常が起きても巡回ごとに保持する", () => {
    const resolved = resolveFinding(withFinding(), resolutionInput);
    const completed = completeRound(resolved, "first", now);
    const next = startRound(completed, { ...roundInput, id: "second" });
    const data = recordEntry(next, {
      ...findingInput,
      roundId: "second",
      description: "再び台車が置かれていた。",
    });
    assert.equal(listFindings(data).length, 2);
    assert.equal(
      listFindings(data).find(({ round }) => round.id === "first").finding.resolved.by,
      "当直担当",
    );
    assert.equal(
      listFindings(data).find(({ round }) => round.id === "second").finding.resolved,
      null,
    );
    assert.deepEqual(
      new Set(listFindings(data).map(({ round }) => round.id)),
      new Set(["first", "second"]),
    );
  });
}

exports.load = registerRoundTests;
