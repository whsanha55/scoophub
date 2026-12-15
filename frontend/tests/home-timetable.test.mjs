import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const { DEFAULT_CONDITIONS, aggregate, columnCells, hasEstimatedAccess, rankItems, rowCells } = await import(
  "../src/domains/home/lib/timetable.ts"
);

// 시간표 응답으로 화면에서 계산하는 값: 행·열 집계와 거르기·정렬.

const cell = (minutes, transfers = minutes === null ? null : 0) => ({
  minutes,
  subway_minutes: minutes === null ? null : minutes - 8,
  transfers,
  legs: [],
  estimated: false,
  start: access(),
  end: access(),
});
function access() {
  return { station: { id: 1, name: "성수", distance_m: 400 }, minutes: 5, method: "WALK" };
}

// cells[i][j] = 핀 i → 목적지 j
function timetableOf(cells) {
  return {
    pins: cells.map(() => ({ candidates: [access()] })),
    destinations: (cells[0] ?? []).map(() => ({ candidates: [access()] })),
    cells,
  };
}

const conditions = (patch = {}) => ({ ...DEFAULT_CONDITIONS, ...patch });
const order = (ranked) => ranked.map((item) => item.index);
const passing = (ranked) => ranked.filter((item) => item.passes).map((item) => item.index);

test("집계: 최대·평균·합계·차이(최대 − 최소)", () => {
  assert.deepEqual(aggregate([cell(30), cell(40), cell(50)]), {
    max: 50,
    min: 30,
    avg: 40,
    sum: 120,
    diff: 20,
    hasMissing: false,
  });
  // 한 칸이면 차이는 0
  assert.equal(aggregate([cell(25)]).diff, 0);
});

test("집계: 연결 없는 칸(null)은 빼고 계산하고 hasMissing 으로 표시한다. 다 비면 값은 모두 null", () => {
  const stats = aggregate([cell(30), cell(null), cell(50)]);
  assert.equal(stats.avg, 40);
  assert.equal(stats.sum, 80);
  assert.equal(stats.hasMissing, true);
  assert.deepEqual(aggregate([cell(null), cell(null)]), {
    max: null,
    min: null,
    avg: null,
    sum: null,
    diff: null,
    hasMissing: true,
  });
  assert.equal(aggregate([]).hasMissing, false);
});

test("행은 핀의 칸들, 열은 목적지의 칸들이다", () => {
  const t = timetableOf([
    [cell(10), cell(20)],
    [cell(30), cell(40)],
  ]);
  assert.deepEqual(rowCells(t, 1).map((c) => c.minutes), [30, 40]);
  assert.deepEqual(columnCells(t, 1).map((c) => c.minutes), [20, 40]);
  assert.deepEqual(rowCells(t, 5), []);
});

// 핀 3개 × 목적지 2개
const t = timetableOf([
  [cell(40, 1), cell(50, 2)], // 핀 0: 최대 50, 합 90, 차이 10
  [cell(30, 0), cell(60, 0)], // 핀 1: 최대 60, 합 90, 차이 30
  [cell(35, 1), cell(45, 1)], // 핀 2: 최대 45, 합 80, 차이 10
]);

test("정렬: 고른 기준이 작은 순, 같으면 요청 순서", () => {
  assert.deepEqual(order(rankItems(t, conditions({ sortBy: "max" }))), [2, 0, 1]);
  assert.deepEqual(order(rankItems(t, conditions({ sortBy: "sum" }))), [2, 0, 1]);
  assert.deepEqual(order(rankItems(t, conditions({ sortBy: "diff" }))), [0, 2, 1]);
  assert.deepEqual(order(rankItems(t, conditions({ sortBy: "avg" }))), [2, 0, 1]);
});

test("축을 목적지로 바꾸면 열마다 핀들의 시간으로 순위를 매긴다", () => {
  // 목적지 0: 40·30·35 (최대 40), 목적지 1: 50·60·45 (최대 60)
  const ranked = rankItems(t, conditions({ axis: "destinations" }));
  assert.deepEqual(order(ranked), [0, 1]);
  assert.equal(ranked[0].stats.max, 40);
});

test("거르기: 모두 N분 이내 · 서로 차이 N분 이내 · 환승 N회 이하", () => {
  assert.deepEqual(passing(rankItems(t, conditions({ allWithin: 50 }))), [2, 0]);
  assert.deepEqual(passing(rankItems(t, conditions({ diffWithin: 10 }))), [2, 0]);
  assert.deepEqual(passing(rankItems(t, conditions({ maxTransfers: 1 }))), [2, 1]);
  assert.deepEqual(passing(rankItems(t, conditions({ maxTransfers: 0 }))), [1]);
  // 여러 조건은 모두 통과해야 한다
  assert.deepEqual(passing(rankItems(t, conditions({ allWithin: 50, maxTransfers: 1 }))), [2]);
  // 걸러진 항목도 목록에 남는다(흐리게 보인다)
  assert.equal(rankItems(t, conditions({ allWithin: 0 })).length, 3);
});

test("거르기: 특정 대상 N분 이내는 대상과 분이 모두 있을 때만 걸고, 대상이 시간표 밖이면 걸지 않는다", () => {
  // 목적지 0 까지 35분 이내 → 핀 1(30)·핀 2(35)
  assert.deepEqual(passing(rankItems(t, conditions({ targetIndex: 0, targetWithin: 35 }))), [2, 1]);
  assert.deepEqual(passing(rankItems(t, conditions({ targetIndex: 0, targetWithin: null }))), [2, 0, 1]);
  assert.deepEqual(passing(rankItems(t, conditions({ targetIndex: null, targetWithin: 1 }))), [2, 0, 1]);
  assert.deepEqual(passing(rankItems(t, conditions({ targetIndex: 9, targetWithin: 1 }))), [2, 0, 1]);
  // 목적지 축: 핀 1 에서 40분 이내 → 목적지 0(30)
  assert.deepEqual(passing(rankItems(t, conditions({ axis: "destinations", targetIndex: 1, targetWithin: 40 }))), [0]);
});

test("연결 없는 칸이 있으면 그 칸을 봐야 하는 조건은 통과하지 못하고, 정렬은 뒤로 간다", () => {
  const gaps = timetableOf([
    [cell(10), cell(null)], // 핀 0: 이어진 칸만 보면 가장 빠르지만 연결 없는 칸이 있다
    [cell(40), cell(45)],
    [cell(null), cell(null)], // 핀 2: 아무 데도 이어지지 않는다
    [cell(30), cell(50)],
  ]);
  assert.deepEqual(order(rankItems(gaps, conditions({ sortBy: "max" }))), [1, 3, 0, 2]);
  assert.deepEqual(passing(rankItems(gaps, conditions({ allWithin: 100 }))), [1, 3]);
  assert.deepEqual(passing(rankItems(gaps, conditions({ diffWithin: 100 }))), [1, 3]);
  assert.deepEqual(passing(rankItems(gaps, conditions({ maxTransfers: 5 }))), [1, 3]);
  // 특정 대상이 이어져 있으면 다른 칸이 비어도 그 조건은 통과한다
  assert.deepEqual(passing(rankItems(gaps, conditions({ targetIndex: 0, targetWithin: 30 }))), [3, 0]);
});

test("지하철로 이어졌는데 환승이 비어 있으면(같은 역) 환승 0회로 본다", () => {
  const sameStation = timetableOf([[{ ...cell(12), transfers: null, subway_minutes: null }]]);
  assert.deepEqual(passing(rankItems(sameStation, conditions({ maxTransfers: 0 }))), [0]);
});

test("한 칸이라도 공식 추정을 썼으면 안내를 띄운다", () => {
  assert.equal(hasEstimatedAccess(timetableOf([[cell(10), cell(20)]])), false);
  assert.equal(hasEstimatedAccess(timetableOf([[cell(10), { ...cell(20), estimated: true }]])), true);
});
