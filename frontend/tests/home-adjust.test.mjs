import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_FUEL_EFFICIENCY,
  DEFAULT_FUEL_PRICE,
  adjustmentError,
  adjustmentFromNote,
  notePatchFrom,
  numberFieldText,
  parseBudgetWan,
  parseConversionRate,
  parseFuelEfficiency,
  parseFuelPrice,
  scoreInputFrom,
} from "../src/domains/home/lib/adjust.ts";

// 기준(평점 가중치·예산·전환율·연비·유류비) 조정: 화면 입력 ↔ 저장 값 ↔ 점수 입력.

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

const VALUES = { weightTime: 0.4, weightCost: 0.4, weightHome: 0.2, budgetMonthlyWan: 150, conversionRate: 4.5, fuelEfficiency: 12, fuelPrice: 1750 };

test("노트 값에서 조정 값을 만든다. 전환율이 비어 있으면 기본값 4.5, 연비·유류비가 비어 있으면 null(기본값)이다", () => {
  assert.deepEqual(adjustmentFromNote(note()), VALUES);
  // 서버가 저장하지 않은 키를 null 로 비워 둘 때
  const unset = note({
    budget_monthly_wan: null,
    settings: { fuel_efficiency: null, fuel_price: null, conversion_rate: null },
  });
  assert.deepEqual(adjustmentFromNote(unset), { ...VALUES, budgetMonthlyWan: null, fuelEfficiency: null, fuelPrice: null });
  // 기본값으로 채워 줄 때(연비 12·유류비 1750)는 그 값을 그대로 쓴다
  assert.deepEqual(adjustmentFromNote(note({ settings: { fuel_efficiency: 12, fuel_price: 1750, conversion_rate: 4.5 } })), VALUES);
});

test("연비·유류비 저장: 바뀐 키만 settings 에 담고, 비운 칸은 null 을 보내 기본값으로 되돌린다", () => {
  const saved = adjustmentFromNote(note());
  assert.deepEqual(notePatchFrom({ ...saved, fuelEfficiency: 13.5 }, saved), { settings: { fuel_efficiency: 13.5 } });
  assert.deepEqual(notePatchFrom({ ...saved, fuelPrice: 2000 }, saved), { settings: { fuel_price: 2000 } });
  assert.deepEqual(
    notePatchFrom({ ...saved, fuelEfficiency: null, fuelPrice: null, conversionRate: 4.0 }, saved),
    { settings: { conversion_rate: 4.0, fuel_efficiency: null, fuel_price: null } },
  );
  // 처음부터 저장하지 않은 칸을 비워 둔 채로 있으면 보내지 않는다
  const unset = adjustmentFromNote(note({ settings: { fuel_efficiency: null, fuel_price: null, conversion_rate: 4.5 } }));
  assert.deepEqual(notePatchFrom(unset, unset), {});
  assert.deepEqual(notePatchFrom({ ...unset, fuelPrice: 1750 }, unset), { settings: { fuel_price: 1750 } });
});

test("저장 요청은 바뀐 값만 담고, 전환율은 settings.conversion_rate 로 보낸다. 비운 예산은 null 을 보내 지운다", () => {
  const saved = adjustmentFromNote(note());
  assert.deepEqual(notePatchFrom(saved, saved), {});
  const changed = { ...saved, weightTime: 0.6, budgetMonthlyWan: null, conversionRate: 3.5 };
  assert.deepEqual(notePatchFrom(changed, saved), {
    weight_time: 0.6,
    budget_monthly_wan: null,
    settings: { conversion_rate: 3.5 },
  });
  // 예산이 아직 없을 때 값을 넣으면 보낸다
  const noBudget = { ...saved, budgetMonthlyWan: null };
  assert.deepEqual(notePatchFrom({ ...noBudget, budgetMonthlyWan: 120 }, noBudget), { budget_monthly_wan: 120 });
  // 처음부터 없던 예산을 비워 두면 값이 같아 보내지 않는다
  assert.deepEqual(notePatchFrom(noBudget, noBudget), {});
});

test("기준 검증: 가중치의 합이 0이면 서버가 거절하므로 저장하기 전에 막는다", () => {
  const values = adjustmentFromNote(note());
  assert.equal(adjustmentError(values), null);
  assert.equal(adjustmentError({ ...values, weightTime: 0 }), null);
  assert.equal(
    adjustmentError({ ...values, weightTime: 0, weightCost: 0, weightHome: 0 }),
    "가중치의 합은 0보다 커야 합니다",
  );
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

test("연비·유류비 입력: 연비는 0보다 큰 숫자(소수 첫째 자리까지), 유류비는 양의 정수. 빈칸은 기본값(null)", () => {
  assert.equal(parseFuelEfficiency(""), null);
  assert.equal(parseFuelEfficiency("12"), 12);
  assert.equal(parseFuelEfficiency(" 12.54 "), 12.5);
  assert.equal(parseFuelEfficiency("12.5"), 12.5);
  for (const text of ["0", "-1", "1e3", "abc", "1,2"]) assert.equal(parseFuelEfficiency(text), undefined, text);
  assert.equal(parseFuelPrice(""), null);
  assert.equal(parseFuelPrice("1750"), 1750);
  assert.equal(parseFuelPrice(" 2000 "), 2000);
  for (const text of ["0", "-100", "1750.5", "1천원"]) assert.equal(parseFuelPrice(text), undefined, text);
  // 기본값은 자리 표시글로 보인다
  assert.equal(DEFAULT_FUEL_EFFICIENCY, 12);
  assert.equal(DEFAULT_FUEL_PRICE, 1750);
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

// 숫자 입력 칸에 보일 글자. 입력 중인 글자는 그 글자가 뜻하는 값이 그대로인 동안만 보인다.
// 저장 응답으로 값이 달라지면(서버가 다른 값을 돌려주면) 글자를 내려놓고 저장된 값을 보여 준다.
test("입력 중인 글자는 값이 그대로인 동안만 보이고, 값이 달라지면 저장된 값을 보여 준다", () => {
  assert.deepEqual(numberFieldText(null, 150, parseBudgetWan), { text: "150", invalid: false });
  assert.deepEqual(numberFieldText(null, null, parseBudgetWan), { text: "", invalid: false });
  // 타이핑 중: 글자가 뜻하는 값이 그대로다
  assert.deepEqual(numberFieldText({ text: "12", value: 12 }, 12, parseBudgetWan), { text: "12", invalid: false });
  // 아직 숫자가 아닌 글자("4.")는 값이 안 바뀐 동안 그대로 둔다
  assert.deepEqual(numberFieldText({ text: "4.", value: 4.5 }, 4.5, parseConversionRate), { text: "4.", invalid: true });
  // 저장 응답이 다른 값이면(서버가 거절한 값 등) 그 값을 보여 준다
  assert.deepEqual(numberFieldText({ text: "", value: null }, 150, parseBudgetWan), { text: "150", invalid: false });
  // 글자가 숫자가 아닌데 밑의 값이 바뀌었으면 글자를 내려놓는다
  assert.deepEqual(numberFieldText({ text: "4.", value: 4.5 }, 5, parseConversionRate), { text: "5", invalid: false });
  // 비우면 안 되는 칸(전환율)을 비우면 글자를 그대로 보이고 무효로 표시한다. 값은 바뀌지 않았다
  assert.deepEqual(numberFieldText({ text: "", value: 4.5 }, 4.5, parseConversionRate, false), { text: "", invalid: true });
  assert.deepEqual(numberFieldText({ text: "4.5", value: 4.5 }, 4.5, parseConversionRate, false), { text: "4.5", invalid: false });
  // 비울 수 있는 칸(예산)을 비우면 값 없음(null)으로 올린다
  assert.deepEqual(numberFieldText({ text: "", value: null }, null, parseBudgetWan), { text: "", invalid: false });
});
