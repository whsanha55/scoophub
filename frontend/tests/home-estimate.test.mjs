import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다.
const {
  ESTIMATE_BUTTON_LABEL,
  ESTIMATE_FALLBACK_MESSAGE,
  ESTIMATE_FAILED_LABEL,
  ESTIMATE_LIMIT_NOTICE,
  ESTIMATE_LOADING_LABEL,
  ESTIMATE_NO_ROUTE_LABEL,
  ESTIMATE_RETRY_LABEL,
  HTTP_BAD_REQUEST,
  HTTP_TOO_MANY_REQUESTS,
  MAX_ESTIMATED_CELLS,
  activeEstimateCount,
  blockedNotice,
  blockedReason,
  cellKey,
  estimateBasisLabel,
  estimateButtonLabel,
  estimateFailureLabel,
  estimateHasRetry,
  estimateReducer,
  estimateValueLabel,
  failureMessage,
  failureStatus,
  isRetryableFailure,
} = await import("../src/domains/home/lib/estimate.ts");
const { formatKstClock } = await import("../src/domains/home/lib/format.ts");
const { ApiError } = await import("../src/domains/home/lib/api.ts");

// '—' 칸의 대중교통 추정 — 버튼 글자·상태 전이·서로 다른 칸 수 상한·429 처리. 순수 로직만 본다(화면은 node:test 로 돌릴 수 없다).

const loading = { status: "loading" };
const done = (minutes = 23) => ({ status: "done", minutes, queriedAt: "2026-12-14T22:30:00Z" });
const failed = (message, httpStatus = 502, retryable = true) => ({ status: "failed", message, httpStatus, retryable });
const QUOTA_MESSAGE = "오늘 대중교통 경로 조회 한도(1000건)를 다 썼습니다. 내일 다시 시도해주세요.";

test("칸 이름표: 핀 index:목적지 index", () => {
  assert.equal(cellKey(0, 0), "0:0");
  assert.equal(cellKey(2, 7), "2:7");
});

test("글자: 버튼은 '대중교통 추정 보기', 조회 중은 '조회 중…', 실패는 '조회 실패 · 메시지', 상한 안내는 표 위 한 줄", () => {
  assert.equal(ESTIMATE_BUTTON_LABEL, "대중교통 추정 보기");
  assert.equal(ESTIMATE_LOADING_LABEL, "조회 중…");
  assert.equal(ESTIMATE_FAILED_LABEL, "조회 실패");
  assert.equal(ESTIMATE_RETRY_LABEL, "다시 시도");
  assert.equal(ESTIMATE_NO_ROUTE_LABEL, "대중교통 경로 없음");
  assert.equal(ESTIMATE_LIMIT_NOTICE, "한 번에 10칸까지 추정할 수 있어요 — 시간표를 다시 계산하면 처음부터");
  assert.equal(estimateButtonLabel(undefined), "대중교통 추정 보기");
  assert.equal(estimateButtonLabel({ status: "idle" }), "대중교통 추정 보기");
  assert.equal(estimateButtonLabel(loading), "조회 중…");
  // 실패 메시지는 서버 detail (429·502) 이나 네트워크 오류 글자를 그대로 보인다
  assert.equal(estimateFailureLabel(failed(QUOTA_MESSAGE, 429, false)), `조회 실패 · ${QUOTA_MESSAGE}`);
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

test("실패의 HTTP 상태: ApiError 면 status 를, 그 밖의 오류는 null 을 가진다", () => {
  const quota = new ApiError(QUOTA_MESSAGE, HTTP_TOO_MANY_REQUESTS);
  assert.ok(quota instanceof Error);
  assert.equal(quota.message, QUOTA_MESSAGE);
  assert.equal(quota.status, 429);
  assert.equal(failureStatus(quota), 429);
  assert.equal(failureStatus(new ApiError("입력값 오류", HTTP_BAD_REQUEST)), 400);
  // 응답 모양이 다르거나 네트워크가 끊긴 오류에는 상태가 없다
  assert.equal(failureStatus(new Error("대중교통 추정 응답이 기대와 다릅니다")), null);
  assert.equal(failureStatus("boom"), null);
  assert.equal(failureStatus(null), null);
});

test("상태 전이: idle → 조회 중 → 값 | 실패(상태·다시 시도 가능 여부 포함), 같은 칸을 두 번 부르지 않는다", () => {
  const key = cellKey(1, 0);
  let states = {};
  states = estimateReducer(states, { type: "start", key });
  assert.deepEqual(states[key], loading);
  // 조회 중인 칸을 다시 누르면 무시한다
  assert.equal(estimateReducer(states, { type: "start", key }), states);
  // 끝난 결과는 조회 중이던 칸에만 들어간다
  const empty = {};
  assert.equal(estimateReducer(empty, { type: "done", key, minutes: 23, queriedAt: "2026-12-14T22:30:00Z" }), empty);
  assert.equal(estimateReducer(empty, { type: "failed", key, message: "HTTP 502", httpStatus: 502 }), empty);
  states = estimateReducer(states, { type: "done", key, minutes: 23, queriedAt: "2026-12-14T22:30:00Z" });
  assert.deepEqual(states[key], done(23));
  // 값이 나온 칸은 다시 부르지 않는다
  assert.equal(estimateReducer(states, { type: "start", key }), states);

  // 실패(502) → 다시 시도 가능 → '다시 시도' → 조회 중
  states = estimateReducer({}, { type: "start", key });
  states = estimateReducer(states, { type: "failed", key, message: "대중교통 경로 조회에 실패했습니다", httpStatus: 502 });
  assert.deepEqual(states[key], failed("대중교통 경로 조회에 실패했습니다"));
  assert.equal(estimateHasRetry(states[key]), true);
  states = estimateReducer(states, { type: "start", key });
  assert.deepEqual(states[key], loading);
  assert.equal(estimateHasRetry(states[key]), false);
});

test("다시 시도: 429(오늘 한도)·400(입력 오류) 는 다시 눌러도 같은 답이라 숨기고, 그 밖의 실패는 다시 시도할 수 있다", () => {
  assert.equal(isRetryableFailure(429), false);
  assert.equal(isRetryableFailure(400), false);
  assert.equal(isRetryableFailure(502), true);
  assert.equal(isRetryableFailure(401), true);
  // 상태가 없는 실패(네트워크 오류·응답 모양) 는 다시 시도할 수 있다
  assert.equal(isRetryableFailure(null), true);
  const key = cellKey(0, 0);
  const states = estimateReducer({}, { type: "start", key });
  const quota = estimateReducer(states, { type: "failed", key, message: QUOTA_MESSAGE, httpStatus: 429 });
  assert.deepEqual(quota[key], failed(QUOTA_MESSAGE, 429, false));
  assert.equal(estimateHasRetry(quota[key]), false);
  // 다시 시도 버튼이 없으니 start 도 받지 않는다
  assert.equal(estimateReducer(quota, { type: "start", key }), quota);
  const invalid = estimateReducer(states, { type: "failed", key, message: "입력값을 확인해 주세요.", httpStatus: 400 });
  assert.equal(estimateHasRetry(invalid[key]), false);
  const network = estimateReducer(states, { type: "failed", key, message: "대중교통 추정 실패 (HTTP 0)", httpStatus: null });
  assert.deepEqual(network[key], failed("대중교통 추정 실패 (HTTP 0)", null, true));
});

test("429 가 한 번이라도 나면 남은 칸의 버튼을 막고 표 위에 서버 안내를 보인다 — 오늘은 어느 칸도 더 못 잰다", () => {
  const first = cellKey(0, 0);
  const second = cellKey(0, 1);
  let states = estimateReducer({}, { type: "start", key: first });
  assert.equal(blockedReason(states, second), null);
  states = estimateReducer(states, { type: "failed", key: first, message: QUOTA_MESSAGE, httpStatus: 429 });
  assert.equal(blockedReason(states, second), QUOTA_MESSAGE);
  assert.equal(blockedNotice(states), QUOTA_MESSAGE);
  // 막힌 칸의 start 는 받지 않는다 — 호출이 카카오 쿼터를 더 쓰지 않게 한다
  assert.equal(estimateReducer(states, { type: "start", key: second }), states);
  // 상한 안내보다 429 안내가 먼저다 (둘 다 걸렸을 때 사용자가 할 수 있는 일은 내일 다시 하는 것뿐이다)
  const full = Object.fromEntries(
    Array.from({ length: MAX_ESTIMATED_CELLS }, (_, i) => [cellKey(i, 2), i === 0 ? failed(QUOTA_MESSAGE, 429, false) : done()]),
  );
  assert.equal(blockedNotice(full), QUOTA_MESSAGE);
  assert.equal(blockedReason(full, cellKey(99, 0)), QUOTA_MESSAGE);
  // 502 실패만 있으면 다른 칸을 막지 않는다
  const failedOnly = { [first]: failed("대중교통 경로 조회에 실패했습니다") };
  assert.equal(blockedNotice(failedOnly), null);
  assert.equal(blockedReason(failedOnly, second), null);
});

test("서로 다른 10칸까지 — 넘으면 남은 칸의 start 를 받지 않고 버튼을 막는다(상한은 칸 수지 호출 수가 아니다)", () => {
  assert.equal(MAX_ESTIMATED_CELLS, 10);
  let states = {};
  for (let i = 0; i < 10; i += 1) {
    const key = cellKey(i, 0);
    assert.equal(blockedReason(states, key), null);
    states = estimateReducer(states, { type: "start", key });
  }
  assert.equal(activeEstimateCount(states), 10);
  assert.equal(blockedNotice(states), ESTIMATE_LIMIT_NOTICE);
  // 11번째 칸: 표 위 안내가 보이고 버튼이 막히며 start 도 받지 않는다
  const eleventh = cellKey(10, 0);
  assert.equal(blockedReason(states, eleventh), ESTIMATE_LIMIT_NOTICE);
  assert.equal(estimateReducer(states, { type: "start", key: eleventh }), states);
  assert.equal(activeEstimateCount(states), 10);

  // 실패한 칸의 '다시 시도'는 이미 자리를 차지한 칸이라 막히지 않는다 — 같은 칸을 다시 부르는 것은 상한에 안 센다
  states = estimateReducer(states, { type: "failed", key: cellKey(0, 0), message: "HTTP 502", httpStatus: 502 });
  assert.equal(blockedReason(states, cellKey(0, 0)), null);
  states = estimateReducer(states, { type: "start", key: cellKey(0, 0) });
  assert.deepEqual(states[cellKey(0, 0)], loading);
  assert.equal(activeEstimateCount(states), 10);

  // 끝난 칸(값·실패)도 조회 중인 칸과 같이 상한에 센다
  assert.equal(activeEstimateCount({ a: done(), b: failed("x"), c: loading, d: { status: "idle" } }), 3);
  assert.equal(blockedNotice({ a: done() }), null);
});
