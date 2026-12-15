import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const { INVALID_TIMETABLE_INPUT_MESSAGE, SUBWAY_DATA_MISSING_MESSAGE, homeApi } = await import(
  "../src/domains/home/lib/api.ts"
);

// /api/home/* 클라이언트의 응답 언랩. 응답은 ApiResponse { success, data } 로 싸여 있고, 오류는 { detail } 이다.

const respond = (status, body) => async () =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// fetch를 갈아끼우고 보낸 요청을 모은다.
async function withFetch(impl, run) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = (path, init = {}) => {
    calls.push({ path, method: init.method ?? "GET", body: init.body === undefined ? undefined : JSON.parse(init.body) });
    return impl(path, init);
  };
  try {
    return { value: await run(), calls };
  } finally {
    globalThis.fetch = original;
  }
}

const request = {
  pins: [
    { name: "집 A", lat: 37.5, lng: 127.0 },
    { name: "집 B", lat: 37.4, lng: 127.1 },
  ],
  destinations: [{ name: "회사", lat: 37.51, lng: 127.02 }],
};
const station = (id, name) => ({ id, name, distance_m: 420 });
const access = { station: station(150, "성수"), minutes: 6, method: "WALK" };
const cell = { minutes: 34, subway_minutes: 22, transfers: 1, legs: [], estimated: false, start: access, end: access };
const timetable = {
  pins: [
    { candidates: [access, { station: station(151, "뚝섬"), minutes: 9, method: "ESTIMATE" }] },
    { candidates: [access] },
  ],
  destinations: [{ candidates: [access] }],
  cells: [[cell], [cell]],
};

test("시간표는 POST 본문으로 핀·목적지를 보내고 data 를 그대로 돌려준다", async () => {
  const { value, calls } = await withFetch(respond(200, { success: true, data: timetable }), () =>
    homeApi.timetable(request),
  );
  assert.deepEqual(calls, [{ path: "/api/home/timetable", method: "POST", body: request }]);
  assert.deepEqual(value, timetable);
});

test("칸 수가 요청한 핀 × 목적지와 맞지 않는 응답은 받지 않는다", async () => {
  const short = { ...timetable, cells: [[cell]] };
  await assert.rejects(
    withFetch(respond(200, { success: true, data: short }), () => homeApi.timetable(request)),
    /맞지 않습니다/,
  );
  const wide = { ...timetable, cells: [[cell, cell], [cell]] };
  await assert.rejects(
    withFetch(respond(200, { success: true, data: wide }), () => homeApi.timetable(request)),
    /맞지 않습니다/,
  );
});

test("시간표 오류: 503(지하철 데이터 없음)·400(본문 검증)은 우리말 안내로 바꾼다", async () => {
  await assert.rejects(
    withFetch(respond(503, { detail: "지하철 데이터가 없습니다" }), () => homeApi.timetable(request)),
    (err) => err.message === SUBWAY_DATA_MISSING_MESSAGE,
  );
  await assert.rejects(
    withFetch(respond(400, { detail: "Invalid request content." }), () => homeApi.timetable(request)),
    (err) => err.message === INVALID_TIMETABLE_INPUT_MESSAGE,
  );
  await assert.rejects(
    withFetch(respond(500, {}), () => homeApi.timetable(request)),
    (err) => err.message === "시간표 조회 실패 (HTTP 500)",
  );
});

test("장소 검색은 query 를 붙여 부르고, 래핑은 성공인데 data 가 비면 실패로 본다", async () => {
  const place = { place_name: "판교역", lat: 37.39, lng: 127.11 };
  const { value, calls } = await withFetch(respond(200, { success: true, data: [place] }), () =>
    homeApi.searchPlaces("판교 역"),
  );
  assert.equal(calls[0].path, "/api/home/places?query=%ED%8C%90%EA%B5%90+%EC%97%AD");
  assert.deepEqual(value, [place]);
  await assert.rejects(
    withFetch(respond(200, { success: true, data: null }), () => homeApi.searchPlaces("판교")),
    (err) => err.message === "장소 검색 실패",
  );
});

test("오류 메시지: 401·403 은 본문과 무관하게 우리말로, 그 밖에는 서버의 detail 을 쓴다", async () => {
  await assert.rejects(
    withFetch(respond(400, { detail: "검색어는 2자 이상 입력해주세요" }), () => homeApi.searchPlaces("판")),
    (err) => err.message === "검색어는 2자 이상 입력해주세요",
  );
  // 본문에 다른 글자가 있어도(인증 프록시의 영문 메시지 등) 로그인·권한 안내는 우리말 그대로다
  await assert.rejects(
    withFetch(respond(401, { detail: "Unauthorized" }), () => homeApi.timetable(request)),
    (err) => err.message === "로그인이 필요합니다",
  );
  await assert.rejects(
    withFetch(respond(403, { success: false, error: { message: "Forbidden" } }), () => homeApi.timetable(request)),
    (err) => err.message === "사는곳 비교는 관리자만 사용할 수 있습니다",
  );
  await assert.rejects(
    withFetch(respond(502, { detail: "장소 검색에 실패했습니다" }), () => homeApi.searchPlaces("판교")),
    (err) => err.message === "장소 검색에 실패했습니다",
  );
});
