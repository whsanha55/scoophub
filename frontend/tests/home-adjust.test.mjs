import assert from "node:assert/strict";
import { test } from "node:test";
import {
  adjustmentFromNote,
  notePatchFrom,
  parseBudgetWan,
  parseConversionRate,
  scoreInputFrom,
} from "../src/domains/home/lib/adjust.ts";

// 기준(평점 가중치·예산·전환율) 조정: 화면 입력 ↔ 저장 값 ↔ 점수 입력.

const note = (overrides = {}) => ({
  id: 7,
  title: "겨울 이사",
  weight_time: 0.4,
  weight_cost: 0.4,
  weight_home: 0.2,
  budget_monthly_wan: 150,
  settings: { fuel_efficiency: 12, fuel_price: 1750, conversion_rate: 4.5 },
  ...overrides,
});

test("노트 값에서 조정 값을 만든다. 전환율이 비어 있으면 기본값 4.5 를 쓴다", () => {
  const values = { weightTime: 0.4, weightCost: 0.4, weightHome: 0.2, budgetMonthlyWan: 150, conversionRate: 4.5 };
  assert.deepEqual(adjustmentFromNote(note()), values);
  const unset = note({
    budget_monthly_wan: null,
    settings: { fuel_efficiency: null, fuel_price: null, conversion_rate: null },
  });
  assert.deepEqual(adjustmentFromNote(unset), { ...values, budgetMonthlyWan: null });
});

test("저장 요청은 바뀐 값만 담고, 전환율은 settings.conversion_rate 로 보낸다", () => {
  const saved = adjustmentFromNote(note());
  assert.deepEqual(notePatchFrom(saved, saved), {});
  const changed = { ...saved, weightTime: 0.6, budgetMonthlyWan: null, conversionRate: 3.5 };
  assert.deepEqual(notePatchFrom(changed, saved), {
    weight_time: 0.6,
    budget_monthly_wan: null,
    settings: { conversion_rate: 3.5 },
  });
});

test("예산 입력: 빈칸은 예산 없음(null), 양의 정수만 값으로, 그 밖에는 아직 입력 중(undefined)", () => {
  assert.equal(parseBudgetWan(""), null);
  assert.equal(parseBudgetWan("150"), 150);
  assert.equal(parseBudgetWan(" 200 "), 200);
  for (const text of ["0", "-5", "1.5", "abc", "1e3"]) assert.equal(parseBudgetWan(text), undefined, text);
});

test("전환율 입력: 0~30 사이의 숫자를 소수 첫째 자리까지. 빈칸·범위 밖·숫자가 아니면 아직 입력 중", () => {
  assert.equal(parseConversionRate("4.5"), 4.5);
  assert.equal(parseConversionRate("4.25"), 4.3);
  assert.equal(parseConversionRate("0"), 0);
  assert.equal(parseConversionRate("30"), 30);
  for (const text of ["", "-1", "31", "abc"]) assert.equal(parseConversionRate(text), undefined, text);
});

test("점수 입력: 노트의 목적지·후보지와 구간 통계, 조정 값을 하나로 묶는다", () => {
  const destinations = [{ id: 1, name: "회사" }];
  const candidates = [{ id: 2, name: "후보지" }];
  const legs = [{ candidate_id: 2, destination_id: 1 }];
  const values = { ...adjustmentFromNote(note()), weightTime: 0.6 };
  assert.deepEqual(scoreInputFrom(note({ destinations, candidates }), legs, values), {
    destinations,
    candidates,
    legs,
    weightTime: 0.6,
    weightCost: 0.4,
    weightHome: 0.2,
    budgetMonthlyWan: 150,
    conversionRate: 4.5,
  });
});
