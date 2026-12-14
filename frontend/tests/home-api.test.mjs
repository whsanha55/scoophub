import assert from "node:assert/strict";
import { test } from "node:test";
import { homeApi } from "../src/domains/home/lib/api.ts";

// /api/home/* 클라이언트의 응답 언랩. 응답 모양은 백엔드 HomeController·dto(feat/home-measure)와 맞춘다:
// ApiResponse { success, data } 로 싸여 있고, 오류는 { detail } 이다.
// 노트 상세는 { note, destinations, candidates, stats } 로 오고, 목적지·후보지 추가·변경은 그 한 건만 돌려준다.

const summary = {
  id: 7,
  title: "겨울 이사",
  weight_time: 0.4,
  weight_cost: 0.4,
  weight_home: 0.2,
  budget_monthly_wan: 150,
  settings: { fuel_efficiency: 12, fuel_price: 1750, conversion_rate: 4.5 },
  last_opened_at: "2026-12-14T23:30:00Z",
  destination_count: 1,
  candidate_count: 1,
};
const destination = { id: 3, note_id: 7, name: "회사", place_name: "판교테크노밸리", address: "경기 성남시 분당구 판교역로 166" };
const candidate = { id: 9, note_id: 7, name: "판교 백현동 아파트", kind: "APARTMENT", memo: "" };
const stat = { candidate_id: 9, destination_id: 3, mode: "CAR", minutes: null, sample_count: 0, prediction: { minutes: 24 } };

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

test("노트 상세는 note 를 펼쳐 목적지·후보지를 붙인 상태와 구간 통계로 나눠 돌려준다", async () => {
  const { value, calls } = await withFetch(
    respond(200, { success: true, data: { note: summary, destinations: [destination], candidates: [candidate], stats: [stat] } }),
    () => homeApi.getNote(7),
  );
  assert.deepEqual(calls, [{ path: "/api/home/notes/7", method: "GET", body: undefined }]);
  assert.deepEqual(value.note, {
    id: 7,
    title: "겨울 이사",
    weight_time: 0.4,
    weight_cost: 0.4,
    weight_home: 0.2,
    budget_monthly_wan: 150,
    settings: summary.settings,
    last_opened_at: "2026-12-14T23:30:00Z",
    destinations: [destination],
    candidates: [candidate],
  });
  assert.deepEqual(value.stats, [stat]);
});

test("목적지·후보지 추가·변경은 그 한 건을, 노트 변경은 노트 요약을 돌려준다", async () => {
  const added = await withFetch(respond(200, { success: true, data: destination }), () =>
    homeApi.addDestination(7, { name: "회사", lat: 37.39, lng: 127.11 }),
  );
  assert.deepEqual(added.value, destination);
  assert.deepEqual(added.calls, [
    { path: "/api/home/notes/7/destinations", method: "POST", body: { name: "회사", lat: 37.39, lng: 127.11 } },
  ]);

  const memo = { memo: "남향" };
  const patched = await withFetch(respond(200, { success: true, data: { ...candidate, memo: "남향" } }), () =>
    homeApi.patchCandidate(7, 9, memo),
  );
  assert.deepEqual(patched.value, { ...candidate, memo: "남향" });
  assert.deepEqual(patched.calls, [{ path: "/api/home/notes/7/candidates/9", method: "PATCH", body: memo }]);

  const saved = await withFetch(respond(200, { success: true, data: { ...summary, weight_time: 0.8 } }), () =>
    homeApi.patchNote(7, { weight_time: 0.8 }),
  );
  assert.deepEqual(saved.value, { ...summary, weight_time: 0.8 });
});

test("삭제는 { deleted: id } 을 돌려주고, 래핑은 성공인데 data 가 비면 실패로 본다", async () => {
  const deleted = await withFetch(respond(200, { success: true, data: { deleted: 9 } }), () =>
    homeApi.deleteCandidate(7, 9),
  );
  assert.equal(deleted.value, undefined);
  assert.deepEqual(deleted.calls, [{ path: "/api/home/notes/7/candidates/9", method: "DELETE", body: undefined }]);

  await assert.rejects(
    withFetch(respond(200, { success: true, data: null }), () => homeApi.getNote(7)),
    /비교 노트 조회 실패/,
  );
});

test("오류 메시지: 401·403 은 본문과 무관하게 우리말로, 그 밖에는 서버의 detail 을 쓴다", async () => {
  await assert.rejects(
    withFetch(respond(400, { detail: "검색어는 2자 이상 입력해주세요" }), () => homeApi.searchPlaces("판")),
    (err) => err.message === "검색어는 2자 이상 입력해주세요",
  );
  await assert.rejects(withFetch(respond(401, {}), () => homeApi.listNotes()), (err) => err.message === "로그인이 필요합니다");
  // 본문에 다른 글자가 있어도(인증 프록시의 영문 메시지 등) 로그인·권한 안내는 우리말 그대로다
  await assert.rejects(
    withFetch(respond(401, { detail: "Unauthorized" }), () => homeApi.listNotes()),
    (err) => err.message === "로그인이 필요합니다",
  );
  await assert.rejects(
    withFetch(respond(403, { detail: "관리자만 사용할 수 있습니다" }), () => homeApi.getStats(7)),
    (err) => err.message === "사는곳 비교는 관리자만 사용할 수 있습니다",
  );
  await assert.rejects(
    withFetch(respond(403, { success: false, error: { message: "Forbidden" } }), () => homeApi.getStats(7)),
    (err) => err.message === "사는곳 비교는 관리자만 사용할 수 있습니다",
  );
  await assert.rejects(
    withFetch(respond(502, { detail: "장소 검색에 실패했습니다" }), () => homeApi.searchPlaces("판교")),
    (err) => err.message === "장소 검색에 실패했습니다",
  );
  // 본문이 없으면 요청별 기본 문구에 상태 코드를 붙인다
  await assert.rejects(
    withFetch(respond(500, {}), () => homeApi.getNote(7)),
    (err) => err.message === "비교 노트 조회 실패 (HTTP 500)",
  );
});
