import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const { SHARE_HASH_MAX_LENGTH, decodeShareState, encodeShareState } = await import(
  "../src/domains/home/lib/share-link.ts"
);
const { DEFAULT_CONDITIONS } = await import("../src/domains/home/lib/timetable.ts");

// 입력 링크: 핀·목적지·조건을 URL 해시(#s=…)에 담고 다시 읽기.

const point = (name, lat = 37.5, lng = 127.1, label) => (label === undefined ? { name, lat, lng } : { name, lat, lng, label });
const state = (patch = {}) => ({
  pins: [point("집", 37.5, 127.1, "경기 성남시 분당구 판교역로 1")],
  destinations: [point("회사", 37.5123, 127.0234)],
  conditions: DEFAULT_CONDITIONS,
  ...patch,
});
const conditions = (patch = {}) => ({ ...DEFAULT_CONDITIONS, ...patch });
// 해시 본문을 직접 쓰는 시험용. value 는 JSON 으로 보내고 앞의 "s=" 만 붙인다.
const hashOf = (value) => `#s=${encodeURIComponent(JSON.stringify(value))}`;
// JSON.stringify 가 쓸 수 없는 표기(1e999)를 시험할 때는 본문을 글자로 준다.
const rawHash = (json) => `#s=${encodeURIComponent(json)}`;
const wires = (patch) => ({
  p: [["집", 37.5, 127.1], ["집 B", 37.6, 127.2, "서울특별시 강남구"]],
  d: [["회사", 37.5123, 127.0234]],
  c: {},
  ...patch,
});

test("왕복: 핀·목적지·조건이 그대로 돌아온다(이름에 쉼표·공백·한글, 주소 있는 점·없는 점)", () => {
  const full = state({
    pins: [point("집 A, 1", 37.5, 127.1, "경기 성남시 분당구 판교역로 1"), point("강남역 근처", 37.5001, 127.001)],
    destinations: [point("회사 (본사)"), point("모임 장소, 카페", 37.4, 127.2, "서울특별시 강남구 테헤란로 1")],
    conditions: conditions({ axis: "destinations", allWithin: 60, targetIndex: 1, targetWithin: 30, diffWithin: 10, maxTransfers: 1, sortBy: "avg" }),
  });
  const encoded = encodeShareState(full);
  assert.notEqual(encoded, null);
  // 해시는 "#" 없이 돌아오고, location.hash 처럼 "#" 을 붙인 것도 읽는다
  assert.ok(encoded.startsWith("s="));
  assert.deepEqual(decodeShareState(`#${encoded}`), full);
  assert.deepEqual(decodeShareState(encoded), full);
  // 기본 조건·주소 없는 점도 그대로
  const plain = state();
  assert.deepEqual(decodeShareState(`#${encodeShareState(plain)}`), plain);
});

test("해시는 짧은 키(p·d·c)의 JSON 을 URI 인코딩하고, 좌표는 소수 5자리까지 담는다", () => {
  const source = state({
    destinations: [point("회사", 37.5123456789, 127.0234567891), point("집", 37.5, 127.1)],
    conditions: conditions({ axis: "destinations", allWithin: 60, maxTransfers: 0, sortBy: "avg" }),
  });
  const encoded = encodeShareState(source);
  const json = JSON.parse(decodeURIComponent(encoded.slice(2)));
  // 점은 [이름, 위도, 경도, 주소?] 배열이고, 조건은 기본값과 다른 키만 담는다
  assert.deepEqual(json, {
    p: [["집", 37.5, 127.1, "경기 성남시 분당구 판교역로 1"]],
    d: [["회사", 37.51235, 127.02346], ["집", 37.5, 127.1]],
    c: { axis: "destinations", allWithin: 60, maxTransfers: 0, sortBy: "avg" },
  });
  const decoded = decodeShareState(`#${encoded}`);
  assert.equal(decoded.destinations[0].lat, 37.51235);
  assert.equal(decoded.destinations[0].lng, 127.02346);
  // 끝의 0 은 붙이지 않는다(37.5 → "37.5")
  assert.equal(decoded.destinations[1].lat, 37.5);
  // 0회·0분 도 조건이라 담는다
  assert.deepEqual(decoded.conditions, { ...DEFAULT_CONDITIONS, axis: "destinations", allWithin: 60, maxTransfers: 0, sortBy: "avg" });
});

test("인코딩은 디코더가 받지 않는 입력(이름 50자 초과·한국 밖 좌표)을 링크로 만들지 않는다", () => {
  // 디코더가 거부하는 링크를 만들면 보내는 쪽만 "복사했어요"를 보고 받는 쪽은 조용히 무시한다.
  // 옛 이력의 긴 이름·검색으로 고른 한국 밖 좌표가 그렇다.
  assert.equal(encodeShareState(state({ pins: [point("x".repeat(51), 37.5, 127.1)] })), null);
  assert.equal(encodeShareState(state({ pins: [point("집", 32.9, 127.1)] })), null);
  assert.equal(encodeShareState(state({ destinations: [point("회사", 37.5, 133.1)] })), null);
  // 50자 안·한국 안은 그대로 만든다
  const ok = encodeShareState(state({ pins: [point("x".repeat(50), 37.5, 127.1)], destinations: [point("회사", 33, 133)] }));
  assert.notEqual(ok, null);
  assert.equal(decodeShareState(`#${ok}`).pins[0].name.length, 50);
});

test("길이 상한: 해시가 2,000자까지는 만들고, 한 글자라도 더하면 null", () => {
  assert.equal(SHARE_HASH_MAX_LENGTH, 2000);
  // 긴 주소(ASCII)로 길이를 맞춘다
  const base = state({ pins: [point("집", 37.5, 127.1, "")], destinations: Array.from({ length: 10 }, (_, n) => point(`회사 ${n}`, 37.51 + n / 100, 127.02)) });
  const baseLength = encodeShareState(base).length;
  assert.ok(baseLength < SHARE_HASH_MAX_LENGTH);
  const fits = encodeShareState({ ...base, pins: [point("집", 37.5, 127.1, "x".repeat(SHARE_HASH_MAX_LENGTH - baseLength))] });
  assert.equal(fits.length, SHARE_HASH_MAX_LENGTH);
  assert.deepEqual(decodeShareState(`#${fits}`).pins[0].label.length, SHARE_HASH_MAX_LENGTH - baseLength);
  const over = encodeShareState({ ...base, pins: [point("집", 37.5, 127.1, "x".repeat(SHARE_HASH_MAX_LENGTH - baseLength + 1))] });
  assert.equal(over, null);
});

test("한국 범위의 끝값(위도 33~39, 경도 124~133)은 받고, 그 밖은 받지 않는다", () => {
  const inside = state({
    pins: [point("제주", 33, 124), point("속초", 39, 133)],
    destinations: [point("서울", 37.5, 127.1)],
  });
  assert.deepEqual(decodeShareState(`#${encodeShareState(inside)}`), inside);
  for (const [lat, lng] of [[32.999, 127], [39.001, 127], [37.5, 123.999], [37.5, 133.001]]) {
    const out = state({ pins: [point("밖", lat, lng)], destinations: [point("서울", 37.5, 127.1)] });
    assert.equal(decodeShareState(hashOf({ ...wires(), p: [["밖", lat, lng]] })), null, `${lat},${lng}`);
    assert.equal(decodeShareState(`#${encodeShareState(out)}`), null, `${lat},${lng}`);
  }
});

test("핀·목적지는 각각 10개까지 받고, 더 많으면 받지 않는다", () => {
  const ten = Array.from({ length: 10 }, (_, n) => [n === 0 ? "집" : `집 ${n}`, 37.5, 127.1]);
  assert.equal(decodeShareState(hashOf({ ...wires(), p: ten, d: ten })).pins.length, 10);
  assert.equal(decodeShareState(hashOf({ ...wires(), p: [...ten, ["넘침", 37.5, 127.1]] })), null);
  assert.equal(decodeShareState(hashOf({ ...wires(), d: [...ten, ["넘침", 37.5, 127.1]] })), null);
});

test("앞부분이 s= 가 아니거나 JSON 이 아니면 null", () => {
  assert.equal(decodeShareState(""), null);
  assert.equal(decodeShareState("#"), null);
  assert.equal(decodeShareState("#x=%7B%7D"), null);
  assert.equal(decodeShareState("#/where-to-live"), null);
  assert.equal(decodeShareState("#s="), null);
  assert.equal(decodeShareState("#s=not-json"), null);
  // 깨진 퍼센트 인코딩(decodeURIComponent 가 던진다)
  assert.equal(decodeShareState("#s=%E0%A4%A"), null);
  // JSON 이어도 객체가 아니면(숫자·배열·null) 받지 않는다
  assert.equal(decodeShareState("#s=42"), null);
  assert.equal(decodeShareState("#s=%5B1%5D"), null);
  assert.equal(decodeShareState("#s=null"), null);
});

test("핀·목적지·조건 중 하나라도 없거나 모양이 다르면 null", () => {
  const ok = wires();
  assert.notEqual(decodeShareState(hashOf(ok)), null);
  assert.equal(decodeShareState(hashOf({ d: ok.d, c: ok.c })), null);
  assert.equal(decodeShareState(hashOf({ p: ok.p, c: ok.c })), null);
  assert.equal(decodeShareState(hashOf({ p: ok.p, d: ok.d })), null);
  // 목록이 아니거나, 점이 배열이 아니면(다른 모양의 JSON) 받지 않는다
  assert.equal(decodeShareState(hashOf({ ...ok, p: "집" })), null);
  assert.equal(decodeShareState(hashOf({ ...ok, p: [{ name: "집", lat: 37.5, lng: 127.1 }] })), null);
  assert.equal(decodeShareState(hashOf({ ...ok, c: 1 })), null);
  // 모르는 키는 무시한다
  assert.deepEqual(decodeShareState(hashOf({ ...ok, extra: true })), decodeShareState(hashOf(ok)));
});

test("점에서 이름·위도·경도가 없거나 이름이 시간표 API 규칙(비지 않음, 50자 이하)에 어긋나면 null", () => {
  const bad = (p) => decodeShareState(hashOf({ ...wires(), p }));
  // 이름·위도·경도가 없다
  assert.equal(bad([[37.5, 127.1]]), null);
  assert.equal(bad([["집", 37.5]]), null);
  assert.equal(bad([["집", null, 127.1]]), null);
  assert.equal(bad([["집", 37.5, undefined]]), null);
  // 이름이 글자가 아니거나 비었거나 50자 초과
  assert.equal(bad([[1, 37.5, 127.1]]), null);
  assert.equal(bad([["   ", 37.5, 127.1]]), null);
  assert.equal(bad([["x".repeat(51), 37.5, 127.1]]), null);
  assert.equal(bad([["x".repeat(50), 37.5, 127.1]]).pins[0].name.length, 50);
  // 좌표가 숫자가 아니거나 유한하지 않다. JSON 표기 1e999 는 JSON.parse 가 Infinity 로 읽는다
  // (JSON.stringify 는 Infinity 를 null 로 쓰니 해시 본문을 직접 쓴다)
  assert.equal(bad([["집", "37.5", 127.1]]), null);
  assert.equal(decodeShareState(rawHash('{"p":[["집",1e999,127.1]],"d":[["회사",37.5,127.1]],"c":{}}')), null);
  assert.equal(decodeShareState(rawHash('{"p":[["집",-1e999,127.1]],"d":[["회사",37.5,127.1]],"c":{}}')), null);
  // 주소는 있으면 글자여야 한다
  assert.equal(bad([["집", 37.5, 127.1, 42]]), null);
  assert.equal(bad([["집", 37.5, 127.1, ""]]).pins[0].label, "");
});

test("조건: 모르는 키는 무시하고, 값이 조건 모양에 어긋나면 null", () => {
  const withC = (c) => decodeShareState(hashOf({ ...wires(), c }));
  // 없는 키는 기본값, null 은 걸지 않음, 모르는 키는 무시
  assert.deepEqual(withC({}).conditions, DEFAULT_CONDITIONS);
  assert.deepEqual(withC({ allWithin: null, targetIndex: null, extra: "x" }).conditions, DEFAULT_CONDITIONS);
  assert.deepEqual(
    withC({ axis: "destinations", allWithin: 60, targetIndex: 1, targetWithin: 30, diffWithin: 10, maxTransfers: 1, sortBy: "avg" }).conditions,
    conditions({ axis: "destinations", allWithin: 60, targetIndex: 1, targetWithin: 30, diffWithin: 10, maxTransfers: 1, sortBy: "avg" }),
  );
  // 축·정렬 키가 모르는 값
  assert.equal(withC({ axis: "sideways" }), null);
  assert.equal(withC({ sortBy: "median" }), null);
  // 숫자 조건: 음수·글자·유한하지 않은 값(1e999 → Infinity)
  assert.equal(withC({ allWithin: -3 }), null);
  assert.equal(withC({ allWithin: "60" }), null);
  assert.equal(
    decodeShareState(rawHash('{"p":[["집",37.5,127.1]],"d":[["회사",37.5,127.1]],"c":{"targetWithin":1e999}}')),
    null,
  );
  assert.equal(withC({ diffWithin: -0.5 }), null);
  assert.equal(withC({ maxTransfers: "1" }), null);
  // 대상 index 는 0 이상의 정수
  assert.equal(withC({ targetIndex: 1.5 }), null);
  assert.equal(withC({ targetIndex: -1 }), null);
  assert.equal(withC({ targetIndex: 0, targetWithin: 0 }).conditions.targetIndex, 0);
});
