import assert from "node:assert/strict";
import { test } from "node:test";
import { candidateLegs } from "../src/domains/home/lib/legs.ts";

// 후보지 × 켜진 목적지의 구간 값: 칸마다 통상 시간 · 임시값 · 자차 예측 · 미측정 중 무엇을 보일지 고른다.

const destination = (d) => ({
  place_name: "", address: "", lat: 0, lng: 0, visits_per_week: 5, arrive_time: "08:30", max_minutes: null,
  mode: "TRANSIT", parking_won: null, enabled: true, sort_order: 0, ...d,
});
const candidate = (c) => ({ note_id: 1, place_name: "", address: "", lat: 0, lng: 0, memo: "", sort_order: 0, ...c });
// 구간 통계의 빈 값. 서버는 모든 구간(후보지 × 켜진 목적지)에 행을 만들고, 표본이 없으면 분·표본 값이 비어 있다.
const NO_SAMPLE = {
  mode: "TRANSIT", minutes: null, error_minutes: null, sample_count: 0, confidence: null, arrival_over: false,
  min_minutes: null, max_minutes: null, fare_won: null, summary: null, landing_url: null, temp_minutes: null,
  temp_fare_won: null, temp_summary: null, temp_landing_url: null, temp_measured_at: null, prediction: null,
};
const stat = (s) => ({ ...NO_SAMPLE, ...s });

const OFFICE = destination({ id: 1, name: "회사", max_minutes: 40 });
const CAR_HQ = destination({ id: 2, name: "본사", mode: "CAR" });
const OFF = destination({ id: 3, name: "꺼진 목적지", enabled: false });

test("통상 시간(표본) → 임시값 → 미측정 순으로 고르고, 자차는 예측만 본다", () => {
  const candidates = [candidate({ id: 10, name: "A" }), candidate({ id: 11, name: "B" }), candidate({ id: 12, name: "C" })];
  const stats = [
    stat({ candidate_id: 10, destination_id: 1, minutes: 42, error_minutes: 2, sample_count: 8, confidence: "NORMAL", arrival_over: true, fare_won: 1250, temp_minutes: 30 }),
    stat({ candidate_id: 10, destination_id: 2, mode: "CAR", prediction: { minutes: 24, fare_won: 5000, distance_m: 24200, summary: "", measured_at: "", measured_date: "" } }),
    stat({ candidate_id: 11, destination_id: 1, temp_minutes: 21, temp_fare_won: null }),
    stat({ candidate_id: 11, destination_id: 2, mode: "CAR" }),
  ];
  const rows = candidateLegs([OFFICE, CAR_HQ, OFF], candidates, stats);
  // 줄은 후보지 입력 순서 그대로, 열은 켜진 목적지만
  assert.deepEqual(rows.map((row) => row.candidate.id), [10, 11, 12]);
  assert.deepEqual(rows.map((row) => row.legs.map((leg) => leg.destination.id)), [[1, 2], [1, 2], [1, 2]]);
  assert.deepEqual(rows.map((row) => row.legs.map((leg) => leg.kind)), [
    ["typical", "prediction"],
    ["temp", "missing"],
    ["missing", "missing"],
  ]);

  const [typical, prediction] = rows[0].legs;
  assert.equal(typical.minutes, 42);
  assert.equal(typical.errorMinutes, 2);
  assert.equal(typical.sampleCount, 8);
  assert.equal(typical.confidence, "NORMAL");
  assert.equal(typical.arrivalOver, true);
  assert.equal(typical.fareWon, 1250);
  // 최대 허용 시간(40분)을 넘으면 한계 초과로 표시한다
  assert.equal(typical.limitExceeded, true);
  assert.equal(prediction.minutes, 24);
  assert.equal(prediction.fareWon, 5000);
  assert.equal(prediction.errorMinutes, null);

  // 임시값은 표본이 아니라서 오차·신뢰도가 없다. 요금을 재지 못했으면 null 이 그대로 실린다
  const [temp] = rows[1].legs;
  assert.equal(temp.minutes, 21);
  assert.equal(temp.fareWon, null);
  assert.equal(temp.sampleCount, 0);
  assert.equal(temp.confidence, null);
  assert.equal(temp.limitExceeded, false);
});

test("후보지가 없으면 빈 표다", () => {
  assert.deepEqual(candidateLegs([OFFICE], [], []), []);
});
