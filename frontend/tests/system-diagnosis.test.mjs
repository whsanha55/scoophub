import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const { fetchDiagnosis, diagnosisBadge } = await import("../src/domains/system/lib/diagnosis.ts");

// /api/diagnosis 클라이언트의 응답 언랩. 응답은 ApiResponse { success, data } 로 싸여 있고, 오류는 { detail } 이다.

const respond = (status, body) => async () =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// fetch를 갈아끼우고 보낸 요청을 모은다.
async function withFetch(impl, run) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = (path, init = {}) => {
    calls.push({ path, method: init.method ?? "GET" });
    return impl(path, init);
  };
  try {
    return { value: await run(), calls };
  } finally {
    globalThis.fetch = original;
  }
}

const report = {
  healthy: false,
  items: [
    { id: "stations", label: "역", passed: false, judged: true, detail: "0개 (기준 650개 이상)" },
    { id: "isolated_nodes", label: "고립 노드", passed: true, judged: true, detail: "0개 (기준 0개 이하)" },
    { id: "transfer_fallback_ratio", label: "환승 기본값 비율", passed: true, judged: false, detail: "환승 구간 0개 — 판단하지 않음" },
  ],
  recovery: {
    summary: "빈 표에 다시 넣는다(scripts/subway/load.sql). 저장소 루트에서 한 줄씩 실행:",
    steps: ["docker cp scripts/subway/. infra-postgres-1:/tmp/subway-load"],
  },
};

test("자가진단 결과는 본문 없이 GET 하고 data 를 그대로 돌려준다", async () => {
  const { value, calls } = await withFetch(respond(200, { success: true, data: report }), () => fetchDiagnosis());
  assert.deepEqual(calls, [{ path: "/api/diagnosis", method: "GET" }]);
  assert.deepEqual(value, report);
});

test("일반 회원(403)·토큰 없음(401)은 우리말 안내로 바꾼다", async () => {
  await assert.rejects(
    withFetch(respond(403, { detail: "super user only" }), () => fetchDiagnosis()),
    /시스템 관리는 관리자만 사용할 수 있습니다/,
  );
  await assert.rejects(
    withFetch(respond(401, { detail: "not authenticated" }), () => fetchDiagnosis()),
    /로그인이 필요합니다/,
  );
});

test("200 이라도 실패 envelope 와 JSON 아닌 오류는 실패로 던진다", async () => {
  await assert.rejects(
    withFetch(respond(200, { success: false, error: { code: "x", message: "점검 조회 실패" } }), () => fetchDiagnosis()),
    /점검 조회 실패/,
  );
  await assert.rejects(
    withFetch(async () => new Response("Bad Gateway", { status: 502 }), () => fetchDiagnosis()),
    /자가진단 조회 실패 \(HTTP 502\)/,
  );
});

test("네트워크 실패(fetch 거절)는 브라우저 영문 대신 우리말 안내로 던진다", async () => {
  const { value } = await withFetch(
    () => Promise.reject(new TypeError("Failed to fetch")),
    async () => {
      try {
        await fetchDiagnosis();
        return null;
      } catch (err) {
        return err.message;
      }
    },
  );
  assert.equal(value, "자가진단 조회 실패 (네트워크 오류)");
});

test("판단하지 않은 항목은 미판단 배지, 나머지는 정상·실패", () => {
  assert.equal(diagnosisBadge({ passed: true, judged: false }), "미판단");
  assert.equal(diagnosisBadge({ passed: true, judged: true }), "정상");
  assert.equal(diagnosisBadge({ passed: false, judged: true }), "실패");
});
