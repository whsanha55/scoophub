import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_FUEL_EFFICIENCY,
  DEFAULT_FUEL_PRICE,
  adjustmentFromNote,
  notePatchFrom,
  numberFieldText,
  parseFuelEfficiency,
  parseFuelPrice,
} from "../src/domains/home/lib/adjust.ts";

// 자차 기준(연비·유류비) 조정: 화면 입력 ↔ 저장 값.

const note = (overrides = {}) => ({
  id: 7,
  title: "겨울 이사",
  settings: { fuel_efficiency: 12, fuel_price: 1750 },
  ...overrides,
});

const VALUES = { fuelEfficiency: 12, fuelPrice: 1750 };

test("노트 값에서 조정 값을 만든다. 연비·유류비가 비어 있으면 null(기본값)이다", () => {
  assert.deepEqual(adjustmentFromNote(note()), VALUES);
  // 서버가 저장하지 않은 키를 null 로 비워 둘 때
  const unset = note({ settings: { fuel_efficiency: null, fuel_price: null } });
  assert.deepEqual(adjustmentFromNote(unset), { fuelEfficiency: null, fuelPrice: null });
});

test("연비·유류비 저장: 바뀐 키만 settings 에 담고, 비운 칸은 null 을 보내 기본값으로 되돌린다", () => {
  const saved = adjustmentFromNote(note());
  assert.deepEqual(notePatchFrom(saved, saved), {});
  assert.deepEqual(notePatchFrom({ ...saved, fuelEfficiency: 13.5 }, saved), { settings: { fuel_efficiency: 13.5 } });
  assert.deepEqual(notePatchFrom({ ...saved, fuelPrice: 2000 }, saved), { settings: { fuel_price: 2000 } });
  assert.deepEqual(
    notePatchFrom({ fuelEfficiency: null, fuelPrice: null }, saved),
    { settings: { fuel_efficiency: null, fuel_price: null } },
  );
  // 처음부터 저장하지 않은 칸을 비워 둔 채로 있으면 보내지 않는다
  const unset = adjustmentFromNote(note({ settings: { fuel_efficiency: null, fuel_price: null } }));
  assert.deepEqual(notePatchFrom(unset, unset), {});
  assert.deepEqual(notePatchFrom({ ...unset, fuelPrice: 1750 }, unset), { settings: { fuel_price: 1750 } });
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

// 숫자 입력 칸에 보일 글자. 입력 중인 글자는 그 글자가 뜻하는 값이 그대로인 동안만 보인다.
// 저장 응답으로 값이 달라지면(서버가 다른 값을 돌려주면) 글자를 내려놓고 저장된 값을 보여 준다.
test("입력 중인 글자는 값이 그대로인 동안만 보이고, 값이 달라지면 저장된 값을 보여 준다", () => {
  assert.deepEqual(numberFieldText(null, 1750, parseFuelPrice), { text: "1750", invalid: false });
  assert.deepEqual(numberFieldText(null, null, parseFuelPrice), { text: "", invalid: false });
  // 타이핑 중: 글자가 뜻하는 값이 그대로다
  assert.deepEqual(numberFieldText({ text: "12", value: 12 }, 12, parseFuelEfficiency), { text: "12", invalid: false });
  // 아직 숫자가 아닌 글자("12.")는 값이 안 바뀐 동안 그대로 둔다
  assert.deepEqual(numberFieldText({ text: "12.", value: 12.5 }, 12.5, parseFuelEfficiency), { text: "12.", invalid: true });
  // 저장 응답이 다른 값이면(서버가 거절한 값 등) 그 값을 보여 준다
  assert.deepEqual(numberFieldText({ text: "", value: null }, 1750, parseFuelPrice), { text: "1750", invalid: false });
  // 글자가 숫자가 아닌데 밑의 값이 바뀌었으면 글자를 내려놓는다
  assert.deepEqual(numberFieldText({ text: "12.", value: 12.5 }, 13, parseFuelEfficiency), { text: "13", invalid: false });
  // 칸을 비우면 값 없음(null)으로 올린다
  assert.deepEqual(numberFieldText({ text: "", value: null }, null, parseFuelPrice), { text: "", invalid: false });
});
