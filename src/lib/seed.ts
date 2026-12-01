import { localDate, localTime, relativeDay } from "./dates";
import { resolveFinding } from "./findings";
import { completeRound, recordEntry, startRound } from "./rounds";
import type { Data, Point, Route } from "./types";

const points: Point[] = [
  {
    id: "staff-door",
    number: 101,
    location: "1階 通用口",
    check: "通用口の施錠",
    importance: "important",
    required: true,
  },
  {
    id: "west-exit",
    number: 103,
    location: "1階 西側非常口",
    check: "非常口付近に通行を妨げる物がないか",
    importance: "important",
    required: true,
  },
  {
    id: "restroom",
    number: 105,
    location: "1階 共用トイレ",
    check: "照明の消し忘れがないか",
    importance: "normal",
    required: true,
  },
  {
    id: "delivery-door",
    number: 107,
    location: "1階 荷受け口",
    check: "扉の閉まりと施錠を確認",
    importance: "important",
    required: true,
  },
  {
    id: "stairs",
    number: 108,
    location: "1階 東階段",
    check: "階段と踊り場に通行を妨げる物がないか",
    importance: "normal",
    required: true,
  },
  {
    id: "meeting-room",
    number: 201,
    location: "2階 会議室",
    check: "空調の切り忘れがないか",
    importance: "normal",
    required: true,
  },
  {
    id: "office-window",
    number: 203,
    location: "2階 執務室 北側",
    check: "窓が閉まり、クレセント錠が掛かっているか",
    importance: "normal",
    required: true,
  },
  {
    id: "archive",
    number: 205,
    location: "2階 書庫",
    check: "扉が閉まり、施錠されているか",
    importance: "normal",
    required: false,
  },
  {
    id: "copy-room",
    number: 206,
    location: "2階 複合機コーナー",
    check: "電源タップの周囲に紙が積まれていないか",
    importance: "normal",
    required: true,
  },
  {
    id: "emergency-light",
    number: 209,
    location: "2階 階段前",
    check: "誘導灯が点灯しているか",
    importance: "important",
    required: true,
  },
  {
    id: "entrance",
    number: 112,
    location: "1階 正面玄関",
    check: "玄関マットのめくれや床の濡れがないか",
    importance: "normal",
    required: false,
  },
];

const routes: Route[] = [
  {
    id: "evening",
    name: "退館前の館内巡回",
    pointIds: [
      "meeting-room",
      "office-window",
      "archive",
      "copy-room",
      "emergency-light",
      "restroom",
      "delivery-door",
      "west-exit",
      "staff-door",
    ],
  },
  {
    id: "morning",
    name: "早朝開錠前の安全巡回",
    pointIds: ["staff-door", "west-exit", "entrance", "delivery-door", "stairs", "emergency-light"],
  },
];

type SeedFinding = { pointId: string; description: string; due: string };

type ClosedRound = {
  id: string;
  routeId: string;
  inspector: string;
  start: Date;
  finish: Date;
  findings?: SeedFinding[];
  excluded?: string[];
};

function localInstant(date: string, time: string): Date {
  return new Date(`${date}T${time}:00+09:00`);
}

function closedRound(data: Data, input: ClosedRound): Data {
  let result = startRound(data, {
    id: input.id,
    routeId: input.routeId,
    inspector: input.inspector,
    now: input.start,
  });
  for (const { point } of result.rounds[0].entries) {
    const finding = input.findings?.find(({ pointId }) => pointId === point.id);
    const status = input.excluded?.includes(point.id) ? "excluded" : "normal";
    result = recordEntry(result, {
      roundId: input.id,
      pointId: point.id,
      status: finding ? "abnormal" : status,
      description: finding?.description,
      due: finding?.due,
    });
  }
  return completeRound(result, input.id, input.finish);
}

export function createSeed(now: Date): Data {
  const today = localDate(now);
  const yesterday = relativeDay(now, -1);
  const twoDaysAgo = relativeDay(now, -2);
  const threeDaysAgo = relativeDay(now, -3);
  const tomorrow = relativeDay(now, 1);
  const midnight = localInstant(today, "00:00");
  const activeStart = new Date(Math.max(midnight.getTime(), now.getTime() - 21 * 60_000));
  const early = localTime(now) < "12:00";

  let data: Data = {
    version: 1,
    facility: "（架空）駅前オフィス",
    inspectors: ["佐々木", "森", "西村", "当直担当"],
    points: points
      .map((point) => ({ ...point }))
      .sort((first, second) => first.number - second.number),
    routes: routes.map((route) => ({ ...route, pointIds: [...route.pointIds] })),
    rounds: [],
  };

  data = closedRound(data, {
    id: "round-three-days-ago",
    routeId: "evening",
    inspector: "森",
    start: localInstant(threeDaysAgo, "18:38"),
    finish: localInstant(threeDaysAgo, "18:54"),
    excluded: ["archive"],
    findings: [
      {
        pointId: "meeting-room",
        description: "会議室の空調が運転中のままだった。",
        due: `${threeDaysAgo}T19:10`,
      },
    ],
  });
  data = resolveFinding(data, {
    roundId: "round-three-days-ago",
    pointId: "meeting-room",
    by: "森",
    now: localInstant(threeDaysAgo, "19:03"),
  });

  data = closedRound(data, {
    id: "round-two-days-ago",
    routeId: "morning",
    inspector: "当直担当",
    start: localInstant(twoDaysAgo, "07:41"),
    finish: localInstant(twoDaysAgo, "07:55"),
    findings: [
      {
        pointId: "entrance",
        description: "正面玄関のマットの角が浮いていた。固定テープの貼り替えが必要。",
        due: `${tomorrow}T14:00`,
      },
    ],
  });

  data = closedRound(data, {
    id: "round-yesterday-morning",
    routeId: "morning",
    inspector: "西村",
    start: localInstant(yesterday, "07:32"),
    finish: localInstant(yesterday, "07:47"),
  });

  data = closedRound(data, {
    id: "round-yesterday-evening",
    routeId: "evening",
    inspector: "西村",
    start: localInstant(yesterday, "18:12"),
    finish: localInstant(yesterday, "18:34"),
    findings: [
      {
        pointId: "west-exit",
        description: "西側非常口の手前に資源回収用の箱が2つ置かれていた。通路を確保する。",
        due: `${yesterday}T19:00`,
      },
    ],
  });

  data = startRound(data, {
    id: "round-today",
    routeId: early ? "morning" : "evening",
    inspector: "佐々木",
    now: activeStart,
  });
  data = recordEntry(data, {
    roundId: "round-today",
    pointId: early ? "staff-door" : "meeting-room",
    status: "normal",
  });
  return recordEntry(data, {
    roundId: "round-today",
    pointId: early ? "west-exit" : "emergency-light",
    status: "abnormal",
    description: early
      ? "西側非常口の前に折りたたみ台車が置かれていた。掲示の保管場所へ移動する。"
      : "誘導灯の表示が断続的に暗くなる。設備担当に点検を依頼する。",
    due: `${tomorrow}T10:30`,
  });
}
