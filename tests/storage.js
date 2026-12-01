const assert = require("node:assert/strict");
const { describe, test } = require("node:test");

const {
  backupFilename,
  parseBackup,
  serializeBackup,
  validateData,
} = require("../src/lib/backup.ts");
const { createCsv, csvCell, csvFilename } = require("../src/lib/csv.ts");
const {
  RECOVERY_KEY,
  STORAGE_KEY,
  initializeData,
  readData,
  replaceData,
  updateData,
  withDataLock,
} = require("../src/lib/storage.ts");

const now = new Date("2026-12-01T01:00:00.000Z");

function example() {
  const point = {
    id: "p1",
    number: 3,
    location: "非常口",
    check: "通路の障害物",
    importance: "important",
    required: true,
  };
  return {
    version: 1,
    facility: "（架空）駅前オフィス",
    inspectors: ["森", "巡回担当"],
    points: [point],
    routes: [{ id: "r1", name: "夕方巡回", pointIds: [point.id] }],
    rounds: [
      {
        id: "log-1",
        routeId: "r1",
        routeName: "夕方巡回",
        inspector: "森",
        startedAt: "2026-11-30T15:45:30.000Z",
        completedAt: "2026-11-30T16:00:00.000Z",
        entries: [
          {
            point: { ...point },
            status: "abnormal",
            finding: {
              description: "台車が置かれている",
              due: "2026-12-01T09:00",
              resolved: { by: "巡回担当", at: "2026-12-01T00:10:00.000Z" },
            },
          },
        ],
      },
    ],
  };
}

function memory(raw = null) {
  const values = new Map();
  if (raw !== null) {
    values.set(STORAGE_KEY, raw);
  }
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

function storageWithExample() {
  return memory(JSON.stringify(example()));
}

function load() {
  describe("バックアップの検証", () => {
    test("JSONを書き出して読み込める", () => {
      const data = example();
      assert.deepEqual(parseBackup(serializeBackup(data), now), data);
    });

    test("UTF-8 BOM付きJSONを読み込める", () => {
      assert.deepEqual(parseBackup(`\uFEFF${JSON.stringify(example())}`, now), example());
    });

    const invalidFiles = [
      ["空文字", "", /データが入っていません/],
      ["空白だけ", " \r\n\t ", /データが入っていません/],
      ["未完のJSON", '{"version":', /JSONを読み取れません/],
      ["配列", "[]", /形式が正しくありません/],
      ["null", "null", /形式が正しくありません/],
      ["バージョンの違い", '{"version":2}', /バージョン/],
    ];
    for (const [name, raw, message] of invalidFiles) {
      test(`${name}のJSONを拒否する`, () => {
        assert.throws(() => parseBackup(raw, now), message);
      });
    }

    const invalidChanges = [
      ["事業所の空欄", (data) => (data.facility = "  "), /事業所名/],
      ["担当者のいない一覧", (data) => (data.inspectors = []), /担当者一覧/],
      ["担当者名の重複", (data) => data.inspectors.push("森"), /担当者名が重複/],
      ["点検番号0", (data) => (data.points[0].number = 0), /1以上の整数/],
      ["点検番号の小数", (data) => (data.points[0].number = 1.5), /1以上の整数/],
      [
        "点検番号の重複",
        (data) => data.points.push({ ...data.points[0], id: "p2" }),
        /点検番号が重複/,
      ],
      [
        "点検ポイントIDの重複",
        (data) => data.points.push({ ...data.points[0], number: 4 }),
        /点検ポイントのIDが重複/,
      ],
      ["異なる重要度", (data) => (data.points[0].importance = "urgent"), /重要度/],
      ["文字列の必須設定", (data) => (data.points[0].required = "yes"), /必須設定/],
      ["順路に存在しない点検", (data) => data.routes[0].pointIds.push("p2"), /登録されていない/],
      ["順路に重複する点検", (data) => data.routes[0].pointIds.push("p1"), /点検ポイントが重複/],
      [
        "順路に点検がない状態",
        (data) => (data.routes[0].pointIds = []),
        /点検ポイントがありません/,
      ],
      ["巡回記録IDの重複", (data) => data.rounds.push(data.rounds[0]), /巡回記録のIDが重複/],
      [
        "同じ順路の未完了巡回が複数",
        (data) => {
          data.rounds[0].completedAt = null;
          data.rounds.push({ ...data.rounds[0], id: "log-2" });
        },
        /未完了の巡回の順路が重複/,
      ],
      [
        "未完了巡回に存在しない順路",
        (data) => {
          data.rounds[0].completedAt = null;
          data.rounds[0].routeId = "r2";
        },
        /順路が登録されていません/,
      ],
      [
        "未完了巡回に存在しない点検",
        (data) => {
          data.rounds[0].completedAt = null;
          data.rounds[0].entries[0].point.id = "p2";
        },
        /登録されていない点検ポイント/,
      ],
      [
        "未入力の必須ポイント付きの完了記録",
        (data) => {
          data.rounds[0].entries[0].finding = null;
          data.rounds[0].entries[0].status = null;
        },
        /未入力の必須ポイント/,
      ],
      [
        "別の点検結果に紐づく異常記録",
        (data) => (data.rounds[0].entries[0].status = "normal"),
        /一致しない異常記録/,
      ],
      [
        "異常の内容の空欄",
        (data) => (data.rounds[0].entries[0].finding.description = " \n"),
        /異常の内容/,
      ],
      [
        "存在しない是正期限",
        (data) => (data.rounds[0].entries[0].finding.due = "2027-02-29T10:00"),
        /是正期限に存在する/,
      ],
      [
        "巡回開始より前の是正期限",
        (data) => (data.rounds[0].entries[0].finding.due = "2026-12-01T00:44"),
        /是正期限が巡回の開始時刻より前/,
      ],
      [
        "開始より前の完了",
        (data) => (data.rounds[0].completedAt = "2026-11-30T15:43:00.000Z"),
        /完了日時が巡回の開始時刻より前/,
      ],
      [
        "開始より前の対応",
        (data) => (data.rounds[0].entries[0].finding.resolved.at = "2026-11-30T14:00:00.000Z"),
        /対応日時が巡回の開始時刻より前/,
      ],
      [
        "未来の開始時刻",
        (data) => (data.rounds[0].startedAt = "2026-12-01T02:00:00.000Z"),
        /開始日時に端末の現在時刻より後/,
      ],
      [
        "未来の完了時刻",
        (data) => (data.rounds[0].completedAt = "2026-12-01T02:00:00.000Z"),
        /完了日時に端末の現在時刻より後/,
      ],
      [
        "未来の対応時刻",
        (data) => (data.rounds[0].entries[0].finding.resolved.at = "2026-12-01T02:00:00.000Z"),
        /対応日時に端末の現在時刻より後/,
      ],
    ];
    for (const [name, change, message] of invalidChanges) {
      test(`${name}を拒否する`, () => {
        const data = example();
        change(data);
        assert.throws(() => parseBackup(serializeBackup(data), now), message);
      });
    }

    test("未登録になった点検ポイントを完了済み記録から残せる", () => {
      const data = example();
      data.points = [];
      data.routes = [];
      assert.deepEqual(validateData(data, now), data);
    });

    test("開始時刻と表示上同じ分の是正期限を受け入れる", () => {
      const data = example();
      data.rounds[0].entries[0].finding.due = "2026-12-01T00:45";
      assert.deepEqual(validateData(data, now), data);
    });
  });

  describe("端末への保存と競合", () => {
    test("初回のみシードを保存し、データを読み直せる", () => {
      const storage = memory();
      assert.deepEqual(readData(storage), { status: "missing", raw: null });
      const first = initializeData(storage, now);
      assert.equal(first.status, "ready");
      assert.deepEqual(readData(storage).data, first.data);
      assert.equal(initializeData(storage, new Date("2027-01-01T00:00:00.000Z")).raw, first.raw);
    });

    for (const raw of ["", "  ", "{破損", '{"version":1}']) {
      test(`壊れた保存値 ${JSON.stringify(raw)} を保持する`, () => {
        const storage = memory(raw);
        const state = initializeData(storage, now);
        assert.equal(state.status, "corrupt");
        assert.equal(state.raw, raw);
        assert.throws(() => updateData(storage, () => example()), /元の保存内容を保持/);
        assert.equal(storage.getItem(STORAGE_KEY), raw);
        assert.equal(storage.getItem(RECOVERY_KEY), null);
      });
    }

    test("端末時計が巻き戻っても保存済み記録をそのまま読む", () => {
      const storage = storageWithExample();
      const original = storage.getItem(STORAGE_KEY);
      const rolledBack = new Date("2026-11-25T00:00:00.000Z");
      assert.throws(() => parseBackup(original, rolledBack), /現在時刻より後/);
      assert.deepEqual(initializeData(storage, rolledBack).data, example());
      assert.equal(storage.getItem(STORAGE_KEY), original);
    });

    test("保存場所を開けない場合に状態を返す", () => {
      const storage = {
        getItem: () => {
          throw new Error("denied");
        },
        setItem: () => {},
      };
      assert.match(initializeData(storage, now).message, /読み取れません/);
    });

    test("古い巡回フォームの保存が最新の巡回内容を上書きしない", () => {
      const storage = storageWithExample();
      const original = readData(storage).data.rounds[0];
      updateData(storage, (data) => {
        data.rounds[0].entries[0].finding.description = "先に保存した点検内容";
        return data;
      });
      assert.throws(
        () => updateData(storage, () => example(), { original, select: (data) => data.rounds[0] }),
        /別のタブで保存データが更新/,
      );
      assert.equal(
        readData(storage).data.rounds[0].entries[0].finding.description,
        "先に保存した点検内容",
      );
    });

    test("古い点検ポイントフォームの保存を拒否する", () => {
      const storage = storageWithExample();
      const original = readData(storage).data.points[0];
      updateData(storage, (data) => {
        data.points[0].location = "北側非常口";
        return data;
      });
      assert.throws(
        () => updateData(storage, () => example(), { original, select: (data) => data.points[0] }),
        /開き直して/,
      );
      assert.equal(readData(storage).data.points[0].location, "北側非常口");
    });

    test("無関係な点検ポイントの変更を保ったまま巡回を保存する", () => {
      const storage = storageWithExample();
      const original = readData(storage).data.rounds[0];
      updateData(storage, (data) => {
        data.points[0].location = "北側非常口";
        return data;
      });
      const data = updateData(
        storage,
        (latest) => {
          latest.rounds[0].entries[0].finding.description = "異常内容を追記";
          return latest;
        },
        { original, select: (latest) => latest.rounds[0] },
      );
      assert.equal(data.rounds[0].entries[0].finding.description, "異常内容を追記");
      assert.equal(data.points[0].location, "北側非常口");
    });

    test("保存処理中に別タブから届いた変更を上書きしない", () => {
      const storage = storageWithExample();
      const concurrent = example();
      concurrent.facility = "先に保存した事業所";
      assert.throws(
        () =>
          updateData(storage, (data) => {
            storage.setItem(STORAGE_KEY, JSON.stringify(concurrent));
            data.facility = "古い事業所";
            return data;
          }),
        /別のタブ/,
      );
      assert.equal(readData(storage).data.facility, "先に保存した事業所");
    });

    test("更新結果の不整合は既存のコピーを変更せず拒否する", () => {
      const storage = storageWithExample();
      const raw = storage.getItem(STORAGE_KEY);
      assert.throws(
        () => updateData(storage, (data) => ({ ...data, points: [] })),
        /登録されていない/,
      );
      assert.equal(storage.getItem(STORAGE_KEY), raw);
    });

    test("不正なバックアップの読み込みは既存のコピーを変更しない", () => {
      const storage = storageWithExample();
      const raw = storage.getItem(STORAGE_KEY);
      assert.throws(() => replaceData(storage, parseBackup("{}", now), raw), /バージョン/);
      assert.equal(storage.getItem(STORAGE_KEY), raw);
    });

    test("バックアップを選んだ後に別タブで変更がある場合は置き換えを拒否する", () => {
      const storage = storageWithExample();
      const raw = storage.getItem(STORAGE_KEY);
      updateData(storage, (data) => ({ ...data, facility: "先に保存した事業所" }));
      assert.throws(() => replaceData(storage, example(), raw), /別のタブ/);
      assert.equal(readData(storage).data.facility, "先に保存した事業所");
    });

    test("明示的な復元時に空の壊れた保存値も別のキーに保全する", () => {
      const storage = memory("");
      replaceData(storage, example(), "");
      assert.equal(storage.getItem(RECOVERY_KEY), "");
      assert.deepEqual(readData(storage).data, example());
    });

    test("二度目の復元でも以前に保全したデータを上書きしない", () => {
      const storage = memory("破損1");
      replaceData(storage, example(), "破損1");
      storage.setItem(STORAGE_KEY, "破損2");
      replaceData(storage, example(), "破損2");
      assert.equal(storage.getItem(RECOVERY_KEY), "破損1");
      assert.equal(storage.getItem(`${RECOVERY_KEY}:2`), "破損2");
    });

    test("破損データを保全できない場合は唯一のコピーを保持する", () => {
      const storage = memory("破損");
      const blocked = {
        ...storage,
        setItem: () => {
          throw new Error("quota");
        },
      };
      assert.throws(() => replaceData(blocked, example(), "破損"), /空き容量や保存設定/);
      assert.equal(storage.getItem(STORAGE_KEY), "破損");
    });

    test("保存ロック経由で更新結果を受け取れる", async () => {
      const storage = storageWithExample();
      const data = await withDataLock(() =>
        updateData(storage, (latest) => ({ ...latest, facility: "別館" })),
      );
      assert.equal(data.facility, "別館");
    });
  });

  describe("CSVへの書き出し", () => {
    test("UTF-8 BOM、改行、点検項目を含む", () => {
      const csv = createCsv(example().rounds);
      assert.equal(csv.charCodeAt(0), 0xfeff);
      assert.equal(csv.split("\r\n").length, 3);
      assert.match(csv, /"巡回日","開始時刻"/);
      assert.match(csv, /"2026-12-01","00:45","2026-12-01","01:00"/);
      assert.match(csv, /"異常あり","台車が置かれている","2026-12-01","09:00","対応済み"/);
      assert.match(csv, /"巡回担当","2026-12-01","09:10"/);
    });

    test("巡回がゼロ件ならBOM付き見出しだけを出力する", () => {
      assert.equal(createCsv([]).split("\r\n").length, 2);
    });

    test("カンマ・引用符・改行を含む値を1セルとして囲む", () => {
      assert.equal(csvCell('倉庫, "東側"\n確認済み'), '"倉庫, ""東側""\n確認済み"');
    });

    for (const formula of ["=1+1", "+1", "-1", "@SUM(A1)", " \t=1", "\n=1", "\u200b=1", "＝1"]) {
      test(`数式の先頭文字を無効化する ${JSON.stringify(formula)}`, () => {
        assert.equal(csvCell(formula), `"'${formula}"`);
      });
    }

    test("バックアップとCSVのファイル名に日本時間の日付を使う", () => {
      const midnight = new Date("2026-11-30T15:00:00.000Z");
      assert.match(backupFilename(midnight), /2026-12-01\.json$/);
      assert.match(csvFilename(midnight), /2026-12-01\.csv$/);
    });
  });
}

module.exports = { load };
