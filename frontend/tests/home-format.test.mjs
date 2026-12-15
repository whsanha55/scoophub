import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const { accessMethodLabel, formatAggregateMinutes, formatDistance, formatKstShort, formatMinutes, transfersLabel } =
  await import("../src/domains/home/lib/format.ts");

// 사는곳 비교 표시 규칙.

test("분은 정수면 그대로, 소수는 1자리까지 쓴다", () => {
  assert.equal(formatMinutes(22), "22");
  assert.equal(formatMinutes(41.5), "41.5");
});

test("집계 값은 소수 1자리로 반올림해 '분'을 붙이고, 값이 없으면 '—'", () => {
  assert.equal(formatAggregateMinutes(40), "40분");
  assert.equal(formatAggregateMinutes(35.25), "35.3분");
  assert.equal(formatAggregateMinutes(100 / 3), "33.3분");
  assert.equal(formatAggregateMinutes(null), "—");
});

test("직선거리: 1km 미만은 m, 그 이상은 km 소수 1자리", () => {
  assert.equal(formatDistance(420), "420m");
  assert.equal(formatDistance(999.6), "1000m");
  assert.equal(formatDistance(1000), "1km");
  assert.equal(formatDistance(1340), "1.3km");
});

test("접근 방법은 도보·대중교통·추정으로", () => {
  assert.equal(accessMethodLabel("WALK"), "도보");
  assert.equal(accessMethodLabel("TRANSIT"), "대중교통");
  assert.equal(accessMethodLabel("ESTIMATE"), "추정");
});

test("환승: 0회는 '환승 없음', 그 밖은 '환승 N회', 지하철을 타지 않은 칸은 빈 글자", () => {
  assert.equal(transfersLabel(0), "환승 없음");
  assert.equal(transfersLabel(2), "환승 2회");
  assert.equal(transfersLabel(null), "");
});

test("이력 저장 시각은 KST 로 '12/12 토 11:12'", () => {
  assert.equal(formatKstShort("2026-12-12T02:12:00Z"), "12/12 토 11:12");
  assert.equal(formatKstShort("invalid"), "");
});
