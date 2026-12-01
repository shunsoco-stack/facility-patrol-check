export type Importance = "normal" | "important";

export type EntryStatus = "normal" | "abnormal" | "excluded";

export type Point = {
  id: string;
  number: number;
  location: string;
  check: string;
  importance: Importance;
  required: boolean;
};

export type Route = {
  id: string;
  name: string;
  pointIds: string[];
};

export type Finding = {
  description: string;
  due: string;
  resolved: { by: string; at: string } | null;
};

export type Entry = {
  point: Point;
  status: EntryStatus | null;
  finding: Finding | null;
};

export type Round = {
  id: string;
  routeId: string;
  routeName: string;
  inspector: string;
  startedAt: string;
  completedAt: string | null;
  entries: Entry[];
};

export type Data = {
  version: 1;
  facility: string;
  inspectors: string[];
  points: Point[];
  routes: Route[];
  rounds: Round[];
};
