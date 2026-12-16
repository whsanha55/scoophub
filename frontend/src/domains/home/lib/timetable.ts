// 시간표 응답으로 화면에서 계산하는 값: 행·열 집계, 거르기·정렬 조건. API 를 다시 부르지 않는다.
import type { Timetable, TimetableCell } from "../types";

// 순위를 매길 축. pins 면 핀마다(목적지들이 "사람"), destinations 면 목적지마다(핀들이 "사람") 비교한다.
export type RankAxis = "pins" | "destinations";
export type SortKey = "max" | "avg" | "sum" | "diff";

// 숫자 조건은 비워 두면(null) 걸지 않는다.
export interface Conditions {
  axis: RankAxis;
  // 모두 N분 이내
  allWithin: number | null;
  // 특정 대상(다른 축의 index)이 N분 이내. 둘 다 있어야 건다
  targetIndex: number | null;
  targetWithin: number | null;
  // 서로 차이(최대 − 최소) N분 이내
  diffWithin: number | null;
  // 환승 N회 이하
  maxTransfers: number | null;
  sortBy: SortKey;
}

export const DEFAULT_CONDITIONS: Conditions = {
  axis: "pins",
  allWithin: null,
  targetIndex: null,
  targetWithin: null,
  diffWithin: null,
  maxTransfers: null,
  sortBy: "max",
};

export const SORT_LABELS: Record<SortKey, string> = { max: "최대", avg: "평균", sum: "합계", diff: "차이" };

// 순위 축의 이름. 조건 패널의 단추("핀 순위")·글자("특정 목적지")와 조건 요약 줄이 같은 말을 쓴다.
// ranked 는 그 축의 순위 이름, other 는 특정 대상이 속한 반대쪽 축의 이름이다.
export const AXIS_LABELS: Record<RankAxis, { ranked: string; other: string }> = {
  pins: { ranked: "핀 순위", other: "목적지" },
  destinations: { ranked: "목적지 순위", other: "핀" },
};

// 칸 묶음(한 행이나 한 열)의 집계. 연결이 없는 칸(minutes null)은 빼고 계산하고, 그런 칸이 있었는지 따로 남긴다.
// 이어진 칸이 하나도 없으면 값은 모두 null 이다.
export interface Aggregate {
  max: number | null;
  min: number | null;
  avg: number | null;
  sum: number | null;
  diff: number | null;
  hasMissing: boolean;
}

export function aggregate(cells: readonly TimetableCell[]): Aggregate {
  const minutes = cells.flatMap((cell) => (cell.minutes === null ? [] : [cell.minutes]));
  const hasMissing = minutes.length < cells.length;
  if (minutes.length === 0) return { max: null, min: null, avg: null, sum: null, diff: null, hasMissing };
  const max = Math.max(...minutes);
  const min = Math.min(...minutes);
  const sum = minutes.reduce((total, value) => total + value, 0);
  return { max, min, avg: sum / minutes.length, sum, diff: max - min, hasMissing };
}

export function rowCells(timetable: Timetable, pinIndex: number): TimetableCell[] {
  return timetable.cells[pinIndex] ?? [];
}

export function columnCells(timetable: Timetable, destinationIndex: number): TimetableCell[] {
  return timetable.cells.flatMap((row) => {
    const cell = row[destinationIndex];
    return cell === undefined ? [] : [cell];
  });
}

// 순위를 매길 항목 하나의 칸들(다른 축의 각 대상까지).
function itemCells(timetable: Timetable, axis: RankAxis, index: number): TimetableCell[] {
  return axis === "pins" ? rowCells(timetable, index) : columnCells(timetable, index);
}

function itemCount(timetable: Timetable, axis: RankAxis): number {
  return axis === "pins" ? timetable.pins.length : timetable.destinations.length;
}

// 칸의 환승 수. 지하철로 이어졌는데 환승이 비어 있으면(핀과 목적지가 같은 역을 써서 타지 않음) 0회로 본다.
// 이어지지 않은 칸은 null.
function transfersOf(cell: TimetableCell): number | null {
  if (cell.minutes === null) return null;
  return cell.transfers ?? 0;
}

// 걸린 조건을 모두 통과하는가. 연결이 없는 칸이 있으면 그 칸을 봐야 하는 조건(모두·차이·환승)은 통과하지 못한다.
function passes(cells: TimetableCell[], stats: Aggregate, conditions: Conditions): boolean {
  if (conditions.allWithin !== null && (stats.hasMissing || stats.max === null || stats.max > conditions.allWithin)) {
    return false;
  }
  if (conditions.targetIndex !== null && conditions.targetWithin !== null) {
    const target = cells[conditions.targetIndex];
    // 대상이 지금 시간표에 없으면(index 밖) 그 조건은 걸지 않는다.
    if (target !== undefined && (target.minutes === null || target.minutes > conditions.targetWithin)) return false;
  }
  if (conditions.diffWithin !== null && (stats.hasMissing || stats.diff === null || stats.diff > conditions.diffWithin)) {
    return false;
  }
  if (conditions.maxTransfers !== null) {
    const limit = conditions.maxTransfers;
    if (!cells.every((cell) => (transfersOf(cell) ?? Infinity) <= limit)) return false;
  }
  return true;
}

export interface RankedItem {
  // 그 축에서의 요청 순서 index
  index: number;
  stats: Aggregate;
  passes: boolean;
}

// 정렬 순서: 연결 없는 칸이 없는 항목이 먼저, 그 안에서 고른 기준값이 작은 순, 같으면 요청 순서.
// 연결 없는 칸이 있는 항목은 뒤로 보내고(이어진 칸만으로 낸 값끼리 비교), 이어진 칸이 아예 없으면 맨 뒤다.
function compareItems(a: RankedItem, b: RankedItem, sortBy: SortKey): number {
  if (a.stats.hasMissing !== b.stats.hasMissing) return a.stats.hasMissing ? 1 : -1;
  const av = a.stats[sortBy];
  const bv = b.stats[sortBy];
  if (av !== bv) {
    if (av === null) return 1;
    if (bv === null) return -1;
    return av - bv;
  }
  return a.index - b.index;
}

// 고른 축의 항목마다 집계·조건 통과 여부를 내고 정렬한다. 걸러진 항목도 목록에 남긴다(화면이 흐리게 보인다).
export function rankItems(timetable: Timetable, conditions: Conditions): RankedItem[] {
  const items = Array.from({ length: itemCount(timetable, conditions.axis) }, (_, index) => {
    const cells = itemCells(timetable, conditions.axis, index);
    const stats = aggregate(cells);
    return { index, stats, passes: passes(cells, stats, conditions) };
  });
  return items.sort((a, b) => compareItems(a, b, conditions.sortBy));
}

// 한 칸이라도 공식 추정을 썼는가(표 위에 안내를 띄운다).
export function hasEstimatedAccess(timetable: Timetable): boolean {
  return timetable.cells.some((row) => row.some((cell) => cell.estimated));
}
