import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const {
  RESTORED_PLACE_LABEL,
  emptyPointForm,
  inputFromEntry,
  pointFormFrom,
  pointFrom,
  pointFromHistory,
  submitBlockedReason,
  toHistoryPoint,
  toTimetablePoint,
  validatePointForm,
} = await import("../src/domains/home/lib/forms.ts");
const { DEFAULT_CONDITIONS } = await import("../src/domains/home/lib/timetable.ts");

// 핀·목적지 입력 폼: 검증과 목록 줄·요청 점으로의 변환.

const place = {
  place_name: "판교테크노밸리",
  address_name: "경기 성남시 분당구 삼평동 690",
  road_address_name: "경기 성남시 분당구 판교로 242",
  category_name: null,
  category_group_name: null,
  phone: null,
  lng: 127.1,
  lat: 37.4,
};

test("저장 막힘 이유: 지도로 고른 위치의 주소를 찾는 동안에만 이유가 있고, 아니면 없다(null)", () => {
  assert.equal(submitBlockedReason(true), "주소를 찾는 중…");
  assert.equal(submitBlockedReason(false), null);
});

test("폼 검증: 장소는 필수, 이름은 비워도 되지만 50자 이하다", () => {
  assert.match(validatePointForm(emptyPointForm()), /위치/);
  assert.equal(validatePointForm({ name: "  ", place }), null);
  assert.match(validatePointForm({ name: "가".repeat(51), place }), /50자/);
  assert.match(validatePointForm({ name: "회사", place: null }), /위치/);
  assert.equal(validatePointForm({ name: "가".repeat(50), place }), null);
});

test("목록 줄: 이름은 앞뒤 공백을 빼고, 위치 글자는 도로명 → 지번 → 장소 이름 순으로 고른다", () => {
  assert.deepEqual(pointFrom({ name: " 회사 ", place }, "k1"), {
    key: "k1",
    name: "회사",
    lat: 37.4,
    lng: 127.1,
    label: "경기 성남시 분당구 판교로 242",
  });
  assert.equal(pointFrom({ name: "회사", place: { ...place, road_address_name: null } }, "k").label, place.address_name);
  assert.equal(
    pointFrom({ name: "회사", place: { ...place, road_address_name: "", address_name: "" } }, "k").label,
    "판교테크노밸리",
  );
  assert.throws(() => pointFrom({ name: "회사", place: null }, "k"));
});

test("목록 줄: 이름을 비우면 장소 이름(지도로 고른 자리는 주소)을 50자까지 쓴다", () => {
  assert.equal(pointFrom({ name: "  ", place }, "k").name, "판교테크노밸리");
  assert.equal(pointFrom({ name: "", place: { ...place, place_name: "가".repeat(60) } }, "k").name, "가".repeat(50));
});

test("수정 폼은 저장된 줄의 이름·좌표·위치 글자로 채우고, 요청 점에는 key·label 이 없다", () => {
  const item = pointFrom({ name: "회사", place }, "k1");
  const form = pointFormFrom(item);
  assert.equal(form.name, "회사");
  assert.equal(form.place.place_name, item.label);
  assert.equal(form.place.lat, 37.4);
  assert.deepEqual(toTimetablePoint(item), { name: "회사", lat: 37.4, lng: 127.1 });
});

test("이력에 넣는 점은 보이던 글자(label)를 함께 담고, 되살리면 그 글자가 보인다", () => {
  const item = pointFrom({ name: "회사", place }, "k1");
  const stored = toHistoryPoint(item);
  assert.deepEqual(stored, { name: "회사", lat: 37.4, lng: 127.1, label: item.label });
  assert.deepEqual(pointFromHistory(stored, "k2"), { ...item, key: "k2" });
});

test("label 없는 예전 이력의 점은 '이력에서 불러온 위치'로 보인다", () => {
  assert.deepEqual(pointFromHistory({ name: "집 A", lat: 37.5, lng: 127 }, "k9"), {
    key: "k9",
    name: "집 A",
    lat: 37.5,
    lng: 127,
    label: RESTORED_PLACE_LABEL,
  });
});

test("'이력에서 불러온 위치'로 보이던 줄을 다시 이력에 넣을 때는 그 말을 주소(label)로 남기지 않는다", () => {
  // label 없는 예전 이력에서 되살린 줄이다. 그대로 다시 계산해도 이 말이 주소인 것처럼 저장되면 안 된다.
  const restored = pointFromHistory({ name: "집 A", lat: 37.5, lng: 127 }, "k3");
  const stored = toHistoryPoint(restored);
  assert.equal(stored.label, undefined);
  assert.equal(JSON.stringify(stored).includes(RESTORED_PLACE_LABEL), false);
  // 되살리면 여전히 그 말로 보인다 — 주소를 지어내지 않는다.
  assert.equal(pointFromHistory(stored, "k4").label, RESTORED_PLACE_LABEL);
});

// 이력·입력 링크 한 건 → 화면 입력칸의 값. 열 때(최근 이력 또는 링크)와 링크를 다시 적용할 때(hashchange)가 같은 길을 쓴다.

test("이력·링크 한 건을 입력칸의 값으로: 핀·목적지는 새 key 의 줄, 조건은 그대로, 없으면 빈 입력", () => {
  let seed = 0;
  const newKey = () => `k-${(seed += 1)}`;
  const entry = {
    pins: [
      { name: "집", lat: 37.5, lng: 127.1, label: "경기 성남시 분당구 판교역로 1" },
      { name: "집 B", lat: 37.6, lng: 127.2 },
    ],
    destinations: [{ name: "회사", lat: 37.51, lng: 127.02 }],
    conditions: { ...DEFAULT_CONDITIONS, axis: "destinations", allWithin: 60 },
  };
  const input = inputFromEntry(entry, newKey);
  assert.deepEqual(input, {
    pins: [
      { key: "k-1", name: "집", lat: 37.5, lng: 127.1, label: "경기 성남시 분당구 판교역로 1" },
      { key: "k-2", name: "집 B", lat: 37.6, lng: 127.2, label: RESTORED_PLACE_LABEL },
    ],
    destinations: [{ key: "k-3", name: "회사", lat: 37.51, lng: 127.02, label: RESTORED_PLACE_LABEL }],
    conditions: entry.conditions,
  });
  // 입력칸의 값만 있다 — 시간표 요청·결과는 없다(시간표는 버튼이 부른다, #395 와 같은 원칙)
  assert.deepEqual(Object.keys(input).sort(), ["conditions", "destinations", "pins"]);
  // 되살릴 것이 없으면(이력도 링크도 없음) 빈 입력에 기본 조건
  assert.deepEqual(inputFromEntry(null, newKey), { pins: [], destinations: [], conditions: DEFAULT_CONDITIONS });
});
