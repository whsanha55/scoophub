import assert from "node:assert/strict";
import { test } from "node:test";
import { RequestSequence } from "../src/domains/home/lib/request-sequence.ts";
import {
  STATS_REREAD_DELAYS_MS,
  affectsStats,
  candidatePatchRemeasures,
  destinationPatchRemeasures,
} from "../src/domains/home/lib/stats-refresh.ts";

// 저장한 변경 뒤 구간 통계(stats)를 다시 읽는 규칙과 응답 순서 가르기. 훅의 타이머·fetch 는 node:test 로
// 돌릴 수 없어서(DOM 없음) 판단만 여기서 본다.

test("요청 번호: 마지막에 시작한 요청만 '현재'다 — 먼저 보낸 요청의 늦은 응답은 버린다", () => {
  const sequence = new RequestSequence();
  const first = sequence.next();
  const second = sequence.next();
  assert.equal(sequence.isCurrent(first), false);
  assert.equal(sequence.isCurrent(second), true);
  assert.equal(sequence.isCurrent(0), false);
  // 번호는 요청 묶음마다 따로 센다
  const other = new RequestSequence();
  assert.equal(other.isCurrent(second), false);
  assert.equal(other.isCurrent(other.next()), true);
});

test("메모만 담은 변경은 구간 통계에 영향을 주지 않는다", () => {
  assert.equal(affectsStats({ memo: "남향" }), false);
  assert.equal(affectsStats({ memo: "" }), false);
});

test("메모 외의 키가 하나라도 있으면 통계를 다시 읽는다(빈 본문도 다시 읽는다)", () => {
  assert.equal(affectsStats({ memo: "남향", name: "판교 백현동 아파트" }), true);
  assert.equal(affectsStats({ home_score: null }), true);
  assert.equal(affectsStats({ enabled: false }), true);
  assert.equal(affectsStats({}), true);
});

test("수정 본문에 위치(좌표)·이동 수단 키가 있으면 서버가 응답 뒤에 다시 잰다(본문은 바뀐 키만 담는다)", () => {
  assert.equal(destinationPatchRemeasures({ name: "본사(신사)" }), false);
  assert.equal(destinationPatchRemeasures({ max_minutes: null, parking_won: null }), false);
  assert.equal(destinationPatchRemeasures({ visits_per_week: 2, arrive_time: "09:00", enabled: false }), false);
  assert.equal(destinationPatchRemeasures({ lat: 37.31 }), true);
  assert.equal(destinationPatchRemeasures({ lng: 127.2 }), true);
  // 목적지는 이동 수단이 바뀌어도 다시 잰다
  assert.equal(destinationPatchRemeasures({ mode: "CAR", parking_won: 3000 }), true);

  assert.equal(candidatePatchRemeasures({ name: "용인 수지 다세대", home_score: null }), false);
  assert.equal(candidatePatchRemeasures({ place_name: "수지구청", address: "수지로 117" }), false);
  assert.equal(candidatePatchRemeasures({ lat: 37.31, lng: 127.12 }), true);
});

test("통계 다시 읽기 시점은 3초·10초 뒤다(비동기 측정이 끝나는 동안)", () => {
  assert.deepEqual(STATS_REREAD_DELAYS_MS, [3000, 10000]);
});
