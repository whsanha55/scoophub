import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const { HISTORY_LIMIT, HISTORY_VERSION, appendHistory, parseHistory, storedHistory } = await import(
  "../src/domains/home/lib/history.ts"
);
const { DEFAULT_CONDITIONS } = await import("../src/domains/home/lib/timetable.ts");

// 시간표 입력 이력(localStorage): 쌓기·자르기와 저장된 값 읽기.

const entry = (n, conditions = DEFAULT_CONDITIONS) => ({
  savedAt: `2026-12-15T00:00:${String(n % 60).padStart(2, "0")}Z`,
  pins: [{ name: `집 ${n}`, lat: 37.5, lng: 127 }],
  destinations: [{ name: "회사", lat: 37.51, lng: 127.02 }],
  conditions,
});

test("새 이력은 맨 앞에 쌓인다(최근 순)", () => {
  const history = appendHistory(appendHistory([], entry(1)), entry(2));
  assert.deepEqual(
    history.map((item) => item.pins[0].name),
    ["집 2", "집 1"],
  );
});

test("이력은 최근 30건만 남기고 오래된 것부터 버린다", () => {
  assert.equal(HISTORY_LIMIT, 30);
  let history = [];
  for (let n = 1; n <= 31; n += 1) history = appendHistory(history, entry(n));
  assert.equal(history.length, 30);
  assert.equal(history[0].pins[0].name, "집 31");
  assert.equal(history[29].pins[0].name, "집 2");
  // 넘긴 배열은 바꾸지 않는다
  const before = [entry(1)];
  appendHistory(before, entry(2));
  assert.equal(before.length, 1);
});

test("저장 모양에는 판(version)이 붙고, 같은 판이면 그대로 읽힌다", () => {
  const conditions = { ...DEFAULT_CONDITIONS, axis: "destinations", allWithin: 50, targetIndex: 1, targetWithin: 30, sortBy: "diff" };
  const stored = storedHistory([entry(1, conditions)]);
  assert.equal(stored.version, HISTORY_VERSION);
  // localStorage 를 거친 것처럼 JSON 으로 오간다
  assert.deepEqual(parseHistory(JSON.parse(JSON.stringify(stored))), [entry(1, conditions)]);
});

test("판이 다르거나 모양이 아니면 빈 이력이다", () => {
  assert.deepEqual(parseHistory(null), []);
  assert.deepEqual(parseHistory("x"), []);
  assert.deepEqual(parseHistory({ version: HISTORY_VERSION + 1, entries: [entry(1)] }), []);
  assert.deepEqual(parseHistory([entry(1)]), []);
});

test("읽을 수 없는 항목은 건너뛰고, 조건은 읽을 수 없는 키만 기본값으로 둔다", () => {
  const broken = { savedAt: "2026-12-15T00:00:00Z", pins: [{ name: "집", lat: "37" }], destinations: [] };
  const oddConditions = { ...entry(2), conditions: { axis: "sideways", allWithin: -3, targetIndex: 1.5, sortBy: "sum" } };
  const parsed = parseHistory({ version: HISTORY_VERSION, entries: [broken, oddConditions, 42] });
  assert.equal(parsed.length, 1);
  assert.deepEqual(parsed[0].conditions, { ...DEFAULT_CONDITIONS, sortBy: "sum" });
  // 조건이 아예 없으면 기본 조건
  assert.deepEqual(parseHistory(storedHistory([{ ...entry(3), conditions: undefined }]))[0].conditions, DEFAULT_CONDITIONS);
});

test("점의 label 은 있으면 읽고, 없거나 글자가 아니면 빼고 읽는다(예전 이력도 버리지 않는다)", () => {
  const labeled = { ...entry(1), pins: [{ name: "집", lat: 37.5, lng: 127, label: "경기 성남시 분당구 판교역로 1" }] };
  const odd = { ...entry(2), pins: [{ name: "집", lat: 37.5, lng: 127, label: 42 }] };
  const parsed = parseHistory(JSON.parse(JSON.stringify(storedHistory([labeled, entry(3), odd]))));
  assert.deepEqual(parsed[0], labeled);
  assert.deepEqual(parsed[1], entry(3));
  assert.deepEqual(parsed[2].pins, [{ name: "집", lat: 37.5, lng: 127 }]);
});
