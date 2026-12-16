import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const {
  ApiError,
  INVALID_ESTIMATE_INPUT_MESSAGE,
  INVALID_TIMETABLE_INPUT_MESSAGE,
  SUBWAY_DATA_MISSING_MESSAGE,
  homeApi,
} = await import("../src/domains/home/lib/api.ts");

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

test("장소 검색 결과는 한국 밖 좌표를 뺀다 — 시간표·추정 API 는 한국 밖 점을 400 으로 거절한다", async () => {
  const korea = { place_name: "판교역", lat: 37.39, lng: 127.11 };
  const jeju = { place_name: "제주공항", lat: 33.506, lng: 126.494 };
  const tokyo = { place_name: "도쿄역", lat: 35.681, lng: 139.767 };
  const sydney = { place_name: "시드니", lat: -33.868, lng: 151.209 };
  const { value } = await withFetch(respond(200, { success: true, data: [korea, tokyo, jeju, sydney] }), () =>
    homeApi.searchPlaces("역"),
  );
  assert.deepEqual(value, [korea, jeju]);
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

// ---- 대중교통 추정 (지하철로 이어지지 않는 칸) ----

const pin = { name: "집 A", lat: 37.5, lng: 127.0 };
const destination = { name: "회사", lat: 37.51, lng: 127.02 };
const estimate = { minutes: 23, transit_sections: 1, queried_at: "2026-12-15T07:30:00+09:00", method: "transit" };

test("대중교통 추정은 pin·destination 을 POST 로 보내고 data 를 그대로 돌려준다. 호출은 누른 칸 하나당 한 번", async () => {
  const { value, calls } = await withFetch(respond(200, { success: true, data: estimate }), () =>
    homeApi.estimateCell(pin, destination),
  );
  assert.deepEqual(calls, [{ path: "/api/home/timetable/estimate", method: "POST", body: { pin, destination } }]);
  assert.deepEqual(value, estimate);
  // 경로가 없으면 minutes·transit_sections 가 null 인 채로 성공이다
  const noRoute = { ...estimate, minutes: null, transit_sections: null };
  const { value: empty } = await withFetch(respond(200, { success: true, data: noRoute }), () =>
    homeApi.estimateCell(pin, destination),
  );
  assert.deepEqual(empty, noRoute);
});

test("대중교통 추정 오류: 400 은 우리말 안내, 429(일일 상한)·502(카카오 실패) 는 서버 detail 을 그대로, 모양이 다른 data 는 받지 않는다", async () => {
  // HTTP 오류는 ApiError 로 상태를 함께 들고 온다 — 화면이 429·400 에서 '다시 시도'를 숨긴다
  await assert.rejects(
    withFetch(respond(400, { detail: "Invalid request content." }), () => homeApi.estimateCell(pin, destination)),
    (err) => err instanceof ApiError && err.status === 400 && err.message === INVALID_ESTIMATE_INPUT_MESSAGE,
  );
  await assert.rejects(
    withFetch(
      respond(429, { detail: "오늘 대중교통 경로 조회 한도(1000건)를 다 썼습니다. 내일 다시 시도해주세요." }),
      () => homeApi.estimateCell(pin, destination),
    ),
    (err) =>
      err instanceof ApiError &&
      err.status === 429 &&
      err.message === "오늘 대중교통 경로 조회 한도(1000건)를 다 썼습니다. 내일 다시 시도해주세요.",
  );
  await assert.rejects(
    withFetch(respond(502, { detail: "대중교통 경로 조회에 실패했습니다" }), () => homeApi.estimateCell(pin, destination)),
    (err) => err instanceof ApiError && err.status === 502 && err.message === "대중교통 경로 조회에 실패했습니다",
  );
  await assert.rejects(
    withFetch(respond(500, {}), () => homeApi.estimateCell(pin, destination)),
    (err) => err instanceof ApiError && err.status === 500 && err.message === "대중교통 추정 실패 (HTTP 500)",
  );
  // 모양이 다른 data 는 상태 없는 오류다 — 다시 시도할 수 있다
  await assert.rejects(
    withFetch(respond(200, { success: true, data: { minutes: 23 } }), () => homeApi.estimateCell(pin, destination)),
    (err) => !(err instanceof ApiError) && /기대와 다릅니다/.test(err.message),
  );
  // 시간표 셀의 transfers(환승 횟수)와 다른 필드다 — transfers 만 있는 응답은 받지 않는다
  await assert.rejects(
    withFetch(respond(200, { success: true, data: { ...estimate, transfers: 1, transit_sections: undefined } }), () =>
      homeApi.estimateCell(pin, destination),
    ),
    /기대와 다릅니다/,
  );
  await assert.rejects(
    withFetch(respond(200, { success: true, data: { ...estimate, method: "WALK" } }), () => homeApi.estimateCell(pin, destination)),
    /기대와 다릅니다/,
  );
});
