const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  localDate,
  localDateTime,
  localTime,
  parseLocalDateTime,
  relativeDay,
} = require("../src/lib/dates.ts");
const { getOverview, isOverdue, resolveFinding } = require("../src/lib/findings.ts");
const { completeRound, filterRounds, recordEntry } = require("../src/lib/rounds.ts");
const { createSeed } = require("../src/lib/seed.ts");
const {
  now,
  findingInput,
  resolutionInput,
  activeRound,
  withFinding,
} = require("./domain-fixture.js");

function registerDateTests() {
  for (const [instant, date, time] of [
    ["2026-11-30T14:59:59Z", "2026-11-30", "23:59"],
    ["2026-11-30T15:00:00Z", "2026-12-01", "00:00"],
    ["2026-12-31T15:30:00Z", "2027-01-01", "00:30"],
    ["2028-02-28T15:10:00Z", "2028-02-29", "00:10"],
  ]) {
    test(`日本時間の日付と時刻 ${instant}`, () => {
      assert.equal(localDate(instant), date);
      assert.equal(localTime(instant), time);
      assert.equal(localDateTime(instant), `${date}T${time}`);
    });
  }

  for (const invalid of [
    "",
    "2026-11-30",
    "2026-11-30T15:50Z",
    "2026-11-30T15:50:30",
    "2026-02-29T10:35",
    "2026-04-31T10:30",
    "2026-11-30T24:00",
    "2026-11-30T09:70",
    "2026-1-01T09:00",
  ]) {
    test(`入力可能な日本時間の形式を検証 ${JSON.stringify(invalid)}`, () => {
      assert.equal(parseLocalDateTime(invalid), null);
    });
  }

  test("日本時間の入力を UTC に変換する", () => {
    assert.equal(parseLocalDateTime("2026-12-01T00:00").toISOString(), "2026-11-30T15:00:00.000Z");
  });
  test("うるう日の入力を受け付ける", () => {
    assert.equal(localDateTime(parseLocalDateTime("2028-02-29T23:59")), "2028-02-29T23:59");
  });
  test("月末と年末をまたいで日付を得る", () => {
    const january = new Date("2026-12-31T15:00:00Z");
    assert.equal(relativeDay(january, -1), "2026-12-31");
    assert.equal(relativeDay(january, -32), "2026-11-30");
  });
}

function registerFindingAndSeedTests() {
  test("是正した担当者と時刻を記録する", () => {
    const data = resolveFinding(withFinding(), resolutionInput);
    assert.deepEqual(data.rounds[0].entries[0].finding.resolved, {
      by: "当直担当",
      at: now.toISOString(),
    });
    assert.equal(getOverview(data, now).open.length, 0);
  });
  test("巡回完了後の異常にも是正対応を記録できる", () => {
    const finished = completeRound(withFinding(), "first", now);
    assert.equal(
      resolveFinding(finished, resolutionInput).rounds[0].entries[0].finding.resolved.by,
      "当直担当",
    );
  });
  test("是正済みの記録への重複対応を拒否する", () => {
    const data = resolveFinding(withFinding(), resolutionInput);
    assert.throws(() => resolveFinding(data, resolutionInput), /既に対応済み/);
  });
  test("未登録の是正担当者を拒否する", () => {
    assert.throws(
      () => resolveFinding(withFinding(), { ...resolutionInput, by: "未登録" }),
      /対応した担当者を選択/,
    );
  });
  test("異常の記録がないポイントの対応を拒否する", () => {
    assert.throws(() => resolveFinding(activeRound(), resolutionInput), /異常が見つかりません/);
  });
  test("巡回開始前の日付の対応記録を拒否する", () => {
    const earlier = new Date(now.getTime() - 60_000);
    assert.throws(
      () => resolveFinding(withFinding(), { ...resolutionInput, now: earlier }),
      /巡回開始より前/,
    );
  });
  test("異常の内容と期限を変えない再保存で是正済み記録を保つ", () => {
    const data = resolveFinding(withFinding(), resolutionInput);
    assert.deepEqual(recordEntry(data, findingInput), data);
  });
  test("異常内容を修正しても記録済みの対応者と時刻を保つ", () => {
    const data = resolveFinding(withFinding(), resolutionInput);
    const revised = recordEntry(data, { ...findingInput, description: "通路に箱と台車があった。" });
    assert.deepEqual(
      revised.rounds[0].entries[0].finding.resolved,
      data.rounds[0].entries[0].finding.resolved,
    );
  });
  test("期限の分を過ぎてから期限超過と判定する", () => {
    const finding = withFinding().rounds[0].entries[0].finding;
    assert.equal(isOverdue(finding, new Date("2026-11-30T07:20:59Z")), false);
    assert.equal(isOverdue(finding, new Date("2026-11-30T07:21:00Z")), true);
  });
  test("対応済みなら期限超過から除く", () => {
    const finding = resolveFinding(withFinding(), resolutionInput).rounds[0].entries[0].finding;
    assert.equal(isOverdue(finding, new Date("2026-12-01T00:00:00Z")), false);
  });

  for (const iso of [
    "2026-11-30T15:00:00Z",
    "2026-11-30T15:27:00Z",
    "2026-12-31T15:15:00Z",
    "2028-02-29T09:45:00Z",
    "2026-05-01T08:10:00Z",
  ]) {
    test(`相対デモデータが当日・期限超過・数日前の完了を含む ${iso}`, () => {
      const date = new Date(iso);
      const data = createSeed(date);
      const overview = getOverview(data, date);
      assert.equal(overview.todayActive.length, 1);
      assert.equal(localDate(overview.todayActive[0].startedAt), localDate(date));
      assert.ok(new Date(overview.todayActive[0].startedAt) <= date);
      assert.ok(overview.open.length >= 2);
      assert.ok(overview.overdue.length >= 1);
      assert.ok(overview.important.length >= 1);
      assert.ok(
        data.rounds.some(
          (round) => round.completedAt && localDate(round.startedAt) === relativeDay(date, -3),
        ),
      );
    });
  }
  test("デモの場所・点検内容・記録時刻・点検結果がそれぞれ異なる", () => {
    const data = createSeed(now);
    assert.equal(data.facility, "（架空）駅前オフィス");
    assert.ok(data.points.length >= 8 && data.points.length <= 12);
    assert.ok(data.points.filter(({ importance }) => importance === "important").length >= 2);
    assert.equal(new Set(data.points.map(({ check }) => check)).size, data.points.length);
    assert.equal(new Set(data.points.map(({ location }) => location)).size, data.points.length);
    assert.equal(
      new Set(data.rounds.map((round) => localTime(round.startedAt))).size,
      data.rounds.length,
    );
    assert.deepEqual(
      new Set(data.rounds.flatMap((round) => round.entries.map(({ status }) => status))),
      new Set(["normal", "abnormal", "excluded", null]),
    );
    assert.equal(data.routes.length, 2);
    assert.notDeepEqual(data.routes[0].pointIds, data.routes[1].pointIds);
  });
  test("過去の異常と期限の違いを残し、期限超過を先に表示する", () => {
    const overview = getOverview(createSeed(now), now);
    assert.deepEqual(overview.open[0], overview.overdue[0]);
    assert.ok(overview.open.some(({ finding }) => !isOverdue(finding, now)));
  });
  test("日付と状態を同時に指定する巡回絞り込み", () => {
    const results = filterRounds(createSeed(now), { date: localDate(now), status: "active" });
    assert.deepEqual(
      results.map(({ id }) => id),
      ["round-today"],
    );
  });
  test("順路・担当・異常の有無を同時に指定する巡回絞り込み", () => {
    const results = filterRounds(createSeed(now), {
      routeId: "morning",
      inspector: "西村",
      abnormal: "no",
    });
    assert.deepEqual(
      results.map(({ id }) => id),
      ["round-yesterday-morning"],
    );
  });
  test("開始日と終了日を含む期間で巡回を新しい順に絞り込む", () => {
    const data = createSeed(now);
    const results = filterRounds(data, {
      from: relativeDay(now, -2),
      to: relativeDay(now, -1),
      abnormal: "yes",
      status: "complete",
    });
    assert.deepEqual(
      results.map(({ id }) => id),
      ["round-yesterday-evening", "round-two-days-ago"],
    );
  });
}

exports.load = function load() {
  registerDateTests();
  registerFindingAndSeedTests();
};
