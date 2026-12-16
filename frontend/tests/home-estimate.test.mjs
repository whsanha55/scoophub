import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const {
  ESTIMATE_BLOCKED_TITLE,
  ESTIMATE_BUTTON_LABEL,
  ESTIMATE_FALLBACK_MESSAGE,
  ESTIMATE_FAILED_LABEL,
  ESTIMATE_LOADING_LABEL,
  ESTIMATE_NO_ROUTE_LABEL,
  ESTIMATE_RETRY_LABEL,
  MAX_ESTIMATED_CELLS,
  activeEstimateCount,
  blockedReason,
  cellKey,
  estimateBasisLabel,
  estimateButtonLabel,
  estimateFailureLabel,
  estimateReducer,
  estimateValueLabel,
  failureMessage,
} = await import("../src/domains/home/lib/estimate.ts");
const { formatKstClock } = await import("../src/domains/home/lib/format.ts");

// '—' 칸의 대중교통 추정 — 버튼 글자·상태 전이·한 번에 추정하는 칸 수 상한. 순수 로직만 본다(화면은 node:test 로 돌릴 수 없다).

const loading = { status: "loading" };
const done = (minutes = 23) => ({ status: "done", minutes, queriedAt: "2026-12-14T22:30:00Z" });
const failed = (message = "대중교통 경로 조회에 실패했습니다") => ({ status: "failed", message });

test("칸 이름표: 핀 index:목적지 index", () => {
  assert.equal(cellKey(0, 0), "0:0");
  assert.equal(cellKey(2, 7), "2:7");
});

test("글자: 버튼은 '대중교통 추정 보기', 조회 중은 '조회 중…', 실패는 '조회 실패 · 메시지'", () => {
  assert.equal(ESTIMATE_BUTTON_LABEL, "대중교통 추정 보기");
  assert.equal(ESTIMATE_LOADING_LABEL, "조회 중…");
  assert.equal(ESTIMATE_FAILED_LABEL, "조회 실패");
  assert.equal(ESTIMATE_RETRY_LABEL, "다시 시도");
  assert.equal(ESTIMATE_NO_ROUTE_LABEL, "대중교통 경로 없음");
  assert.equal(estimateButtonLabel(undefined), "대중교통 추정 보기");
  assert.equal(estimateButtonLabel({ status: "idle" }), "대중교통 추정 보기");
  assert.equal(estimateButtonLabel(loading), "조회 중…");
  // 실패 메시지는 서버 detail (429·502) 이나 네트워크 오류 글자를 그대로 보인다
  assert.equal(estimateFailureLabel(failed("오늘 대중교통 경로 조회 한도(1000건)를 다 썼습니다.")), "조회 실패 · 오늘 대중교통 경로 조회 한도(1000건)를 다 썼습니다.");
  assert.equal(estimateFailureLabel({ status: "idle" }), "");
  // Error 가 아니면(네트워크 오류 등) 공통 안내를 쓴다
  assert.equal(failureMessage(new Error("HTTP 502")), "HTTP 502");
  assert.equal(failureMessage("boom"), ESTIMATE_FALLBACK_MESSAGE);
});

test("글자: 값은 '약 N분', 경로가 없으면 '대중교통 경로 없음', 기준은 '버스 포함 · 조회 HH:MM 기준'(KST)", () => {
  assert.equal(estimateValueLabel(done(23)), "약 23분");
  assert.equal(estimateValueLabel(done(null)), "대중교통 경로 없음");
  assert.equal(estimateValueLabel(loading), "");
  // 22:30 UTC 는 KST 로 다음 날 07:30
  assert.equal(estimateBasisLabel("2026-12-14T22:30:00Z"), "버스 포함 · 조회 07:30 기준");
  assert.equal(estimateBasisLabel("2026-12-15T07:00:00+09:00"), "버스 포함 · 조회 07:00 기준");
  assert.equal(estimateBasisLabel("invalid"), "버스 포함 · 조회  기준");
  assert.equal(formatKstClock("2026-12-14T15:05:00Z"), "00:05");
});

test("상태 전이: idle → 조회 중 → 값 | 실패, 같은 칸을 두 번 부르지 않는다", () => {
  const key = cellKey(1, 0);
  let states = {};
  states = estimateReducer(states, { type: "start", key });
  assert.deepEqual(states[key], loading);
  // 조회 중인 칸을 다시 누르면 무시한다
  assert.equal(estimateReducer(states, { type: "start", key }), states);
  // 끝난 결과는 조회 중이던 칸에만 들어간다
  const empty = {};
  assert.equal(estimateReducer(empty, { type: "done", key, minutes: 23, queriedAt: "2026-12-14T22:30:00Z" }), empty);
  assert.equal(estimateReducer(empty, { type: "failed", key, message: "HTTP 502" }), empty);
  states = estimateReducer(states, { type: "done", key, minutes: 23, queriedAt: "2026-12-14T22:30:00Z" });
  assert.deepEqual(states[key], done(23));
  // 값이 나온 칸은 다시 부르지 않는다
  assert.equal(estimateReducer(states, { type: "start", key }), states);

  // 실패 → 다시 시도 → 조회 중
  states = estimateReducer({}, { type: "start", key });
  states = estimateReducer(states, { type: "failed", key, message: "HTTP 502" });
  assert.deepEqual(states[key], { status: "failed", message: "HTTP 502" });
  states = estimateReducer(states, { type: "start", key });
  assert.deepEqual(states[key], loading);
});

test("한 번에 추정하는 칸은 10개까지 — 넘으면 start 를 받지 않고 버튼을 막는다", () => {
  assert.equal(MAX_ESTIMATED_CELLS, 10);
  let states = {};
  for (let i = 0; i < 10; i += 1) {
    const key = cellKey(i, 0);
    assert.equal(blockedReason(states, key), null);
    states = estimateReducer(states, { type: "start", key });
  }
  assert.equal(activeEstimateCount(states), 10);
  // 11번째 칸: 버튼이 막히고(이유 글자) start 도 받지 않는다 — 호출 수가 누른 칸 수를 넘지 않는다
  const eleventh = cellKey(10, 0);
  assert.equal(blockedReason(states, eleventh), ESTIMATE_BLOCKED_TITLE);
  assert.equal(estimateReducer(states, { type: "start", key: eleventh }), states);
  assert.equal(activeEstimateCount(states), 10);

  // 실패한 칸의 '다시 시도'는 이미 자리를 차지한 칸이라 막히지 않는다
  states = estimateReducer(states, { type: "failed", key: cellKey(0, 0), message: "HTTP 502" });
  assert.equal(blockedReason(states, cellKey(0, 0)), null);
  states = estimateReducer(states, { type: "start", key: cellKey(0, 0) });
  assert.deepEqual(states[cellKey(0, 0)], loading);

  // 끝난 칸(값·실패)도 조회 중인 칸과 같이 상한에 센다
  assert.equal(activeEstimateCount({ a: done(), b: failed(), c: loading, d: { status: "idle" } }), 3);
  assert.equal(ESTIMATE_BLOCKED_TITLE, "한 번에 10칸까지 추정할 수 있어요");
});
