const assert = require("node:assert/strict");
const { test } = require("node:test");
const { deletePoint, deleteRoute, savePoint, saveRoute } = require("../src/lib/points.ts");
const { completeRound, recordEntry } = require("../src/lib/rounds.ts");
const { now, recordInput, fixture, activeRound } = require("./domain-fixture.js");

function registerPointTests() {
  test("番号順にポイントを追加し場所と確認事項の端の空白を除く", () => {
    const data = fixture();
    const point = {
      ...data.points[0],
      id: "door",
      number: 100,
      location: " 2階 ",
      check: " 施錠 ",
    };
    const updated = savePoint(data, point);
    assert.deepEqual(updated.points[0], { ...point, location: "2階", check: "施錠" });
    assert.equal(data.points.length, 2);
  });
  test("自分の番号を保ったままポイントを編集する", () => {
    const data = fixture();
    const updated = savePoint(data, { ...data.points[0], check: "非常口の周辺" });
    assert.equal(updated.points.length, 2);
    assert.equal(updated.points[0].check, "非常口の周辺");
  });
  test("番号が他のポイントと重複すると拒否する", () => {
    const data = fixture();
    assert.throws(
      () => savePoint(data, { ...data.points[0], number: 102 }),
      /ポイント番号 102 は既に/,
    );
  });
  for (const number of [0, -1, 3.4, Number.NaN, Number.MAX_SAFE_INTEGER + 1]) {
    test(`正の安全な整数以外のポイント番号を拒否する ${number}`, () => {
      const data = fixture();
      assert.throws(() => savePoint(data, { ...data.points[0], number }), /1以上の整数/);
    });
  }
  for (const [changes, message] of [
    [{ id: " " }, /識別子/],
    [{ location: " " }, /場所を入力/],
    [{ check: " " }, /確認すること/],
    [{ importance: "other" }, /重要度/],
    [{ required: "yes" }, /必須設定/],
  ]) {
    test(`不正なポイントの入力を拒否する ${Object.keys(changes)[0]}`, () => {
      const data = fixture();
      assert.throws(() => savePoint(data, { ...data.points[0], ...changes }), message);
    });
  }
  test("未完了の巡回で使われているポイントを削除できない", () => {
    assert.throws(() => deletePoint(activeRound(), "exit"), /「退館前」の未完了の巡回/);
  });
  test("現在の順路から外れていても未完了の巡回から参照されるポイントの削除を拒否する", () => {
    const data = saveRoute(activeRound(), { id: "evening", name: "退館前", pointIds: ["light"] });
    assert.throws(() => deletePoint(data, "exit"), /未完了の巡回/);
  });
  test("完了した巡回だけが参照するポイントは削除できる", () => {
    const completed = completeRound(recordEntry(activeRound(), recordInput), "first", now);
    const updated = deletePoint(completed, "exit");
    assert.deepEqual(updated.routes[0].pointIds, ["light"]);
    assert.deepEqual(
      updated.rounds[0].entries.map(({ point }) => point.id),
      ["exit", "light"],
    );
  });
  test("順路に残る唯一のポイントの削除を拒否する", () => {
    assert.throws(() => deletePoint(fixture(), "light"), /「開錠前」に別の点検ポイント/);
  });
  test("見つからないポイントの削除を拒否する", () => {
    assert.throws(() => deletePoint(fixture(), "missing"), /見つかりません/);
  });
  test("順路の名前と点検順を編集する", () => {
    const data = fixture();
    const updated = saveRoute(data, {
      id: "evening",
      name: " 退館の巡回 ",
      pointIds: ["light", "exit"],
    });
    assert.deepEqual(updated.routes[0], {
      id: "evening",
      name: "退館の巡回",
      pointIds: ["light", "exit"],
    });
    assert.deepEqual(data.routes[0].pointIds, ["exit", "light"]);
  });
  for (const [changes, message] of [
    [{ id: " " }, /識別子/],
    [{ name: " " }, /順路名/],
    [{ pointIds: [] }, /1つ以上/],
    [{ pointIds: ["exit", "exit"] }, /2回追加/],
    [{ pointIds: ["exit", "missing"] }, /見つからない/],
  ]) {
    test(`不正な順路の入力を拒否する ${JSON.stringify(changes)}`, () => {
      const data = fixture();
      assert.throws(() => saveRoute(data, { ...data.routes[0], ...changes }), message);
    });
  }
  test("未完了の巡回がある順路は削除できない", () => {
    assert.throws(() => deleteRoute(activeRound(), "evening"), /未完了の巡回を完了/);
  });
  test("削除した順路の巡回履歴を保持する", () => {
    const completed = completeRound(recordEntry(activeRound(), recordInput), "first", now);
    const updated = deleteRoute(completed, "evening");
    assert.equal(updated.routes.length, 1);
    assert.equal(updated.rounds[0].routeName, "退館前");
  });
  test("見つからない順路の削除を拒否する", () => {
    assert.throws(() => deleteRoute(fixture(), "missing"), /見つかりません/);
  });
}

exports.load = registerPointTests;
