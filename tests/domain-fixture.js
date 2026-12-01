const { recordEntry, startRound } = require("../src/lib/rounds.ts");

const now = new Date("2026-11-30T06:50:42.000Z");
const roundInput = { id: "first", routeId: "evening", inspector: "森", now };
const recordInput = { roundId: "first", pointId: "exit", status: "normal" };
const findingInput = {
  ...recordInput,
  status: "abnormal",
  description: "扉の前に箱があった。",
  due: "2026-11-30T16:20",
};
const resolutionInput = { roundId: "first", pointId: "exit", by: "当直担当", now };

function fixture() {
  return {
    version: 1,
    facility: "（架空）事務所",
    inspectors: ["森", "当直担当"],
    points: [
      {
        id: "exit",
        number: 101,
        location: "1階",
        check: "非常口",
        importance: "important",
        required: true,
      },
      {
        id: "light",
        number: 102,
        location: "1階",
        check: "照明",
        importance: "normal",
        required: false,
      },
    ],
    routes: [
      { id: "evening", name: "退館前", pointIds: ["exit", "light"] },
      { id: "morning", name: "開錠前", pointIds: ["light"] },
    ],
    rounds: [],
  };
}

function activeRound() {
  return startRound(fixture(), roundInput);
}

function withFinding() {
  return recordEntry(activeRound(), findingInput);
}

module.exports = {
  now,
  roundInput,
  recordInput,
  findingInput,
  resolutionInput,
  fixture,
  activeRound,
  withFinding,
};
