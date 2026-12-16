// '—' 칸(지하철로 이어지지 않음)의 대중교통 추정 — 상태 전이·글자·서로 다른 칸 수 상한·429(오늘 한도) 처리.
// 카카오 대중교통(버스 포함)은 누른 칸만, 화면이 요청할 때만 부른다. 조회 시각에 따라 값이 달라지고 호출당 쿼터를 쓰기 때문이다.
// 컴포넌트의 효과·상태는 node:test 로 돌릴 수 없어서, 판단은 이 파일에 두고 화면은 결과를 옮기기만 한다.
import { ApiError } from "./api";
import { formatKstClock } from "./format";

// 한 번의 결과에서 추정하는(조회 중·값·실패) 서로 다른 칸 수 상한. 넘으면 남은 칸의 버튼을 막는다 — 같은 칸의 재시도는 세지 않는다.
export const MAX_ESTIMATED_CELLS = 10;

export const ESTIMATE_BUTTON_LABEL = "대중교통 추정 보기";
export const ESTIMATE_LOADING_LABEL = "조회 중…";
export const ESTIMATE_FAILED_LABEL = "조회 실패";
export const ESTIMATE_RETRY_LABEL = "다시 시도";
export const ESTIMATE_NO_ROUTE_LABEL = "대중교통 경로 없음";
export const ESTIMATE_FALLBACK_MESSAGE = "대중교통 추정에 실패했습니다";
// 상한에 걸렸을 때 표 위에 보이는 안내. 비활성 버튼은 title 말풍선도 포커스도 못 받아서 글자로 보인다.
export const ESTIMATE_LIMIT_NOTICE = `한 번에 ${MAX_ESTIMATED_CELLS}칸까지 추정할 수 있어요 — 시간표를 다시 계산하면 처음부터`;

// 다시 눌러도 같은 답이 오는 HTTP 상태 — 429 는 오늘 한도 소진, 400 은 입력이 잘못됐다.
export const HTTP_TOO_MANY_REQUESTS = 429;
export const HTTP_BAD_REQUEST = 400;

// 칸 하나의 추정 상태. 값이 있으면 조회 시각(queriedAt)을 함께 둔다 — "조회 HH:MM 기준"으로 보인다.
// 실패는 HTTP 상태(httpStatus)와 다시 시도 가능 여부를 둔다 — 네트워크 오류처럼 상태가 없는 실패도 있다.
export type EstimateState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; minutes: number | null; queriedAt: string }
  | { status: "failed"; message: string; httpStatus: number | null; retryable: boolean };

// 칸 이름표(cellKey) → 상태. 시간표를 다시 계산하면 빈 상태로 시작한다.
export type EstimateStates = Readonly<Record<string, EstimateState>>;

export type EstimateAction =
  | { type: "start"; key: string }
  | { type: "done"; key: string; minutes: number | null; queriedAt: string }
  | { type: "failed"; key: string; message: string; httpStatus: number | null };

export const IDLE_ESTIMATE: EstimateState = { status: "idle" };

export const EMPTY_ESTIMATES: EstimateStates = {};

// 칸 이름표: 핀 index:목적지 index
export function cellKey(pinIndex: number, destinationIndex: number): string {
  return `${pinIndex}:${destinationIndex}`;
}

// 아직 추정하지 않은 칸(idle)은 상한에 세지 않는다. 조회 중·값·실패는 모두 센다 — 실패한 칸은 다시 시도할 자리를 이미 썼다.
export function isActiveEstimate(state: EstimateState | undefined): boolean {
  return state !== undefined && state.status !== "idle";
}

export function activeEstimateCount(states: EstimateStates): number {
  return Object.values(states).filter(isActiveEstimate).length;
}

// 오류의 HTTP 상태. ApiError(서버 오류 응답)면 status, 그 밖(네트워크 오류·응답 모양)이면 null.
export function failureStatus(err: unknown): number | null {
  return err instanceof ApiError ? err.status : null;
}

// 다시 시도해 소용이 있는가 — 429·400 은 다시 눌러도 같은 답이다. 상태가 없는 실패는 다시 시도할 수 있다.
export function isRetryableFailure(httpStatus: number | null): boolean {
  return httpStatus !== HTTP_TOO_MANY_REQUESTS && httpStatus !== HTTP_BAD_REQUEST;
}

// 429 로 끝난 칸의 서버 안내. 오늘은 어느 칸도 더 못 잰다 — 처음 만난 칸의 메시지를 표 위에 그대로 쓴다.
function quotaExhaustedMessage(states: EstimateStates): string | null {
  for (const state of Object.values(states)) {
    if (state.status === "failed" && state.httpStatus === HTTP_TOO_MANY_REQUESTS) return state.message;
  }
  return null;
}

// 아직 추정하지 않은 칸의 버튼을 막는 이유 — 표 위에 한 줄로 보인다. null 이면 막을 이유가 없다.
// 429 가 한 번이라도 나면 그 안내가 먼저다(둘 다 걸렸을 때 사용자가 할 수 있는 일은 내일 다시 하는 것뿐이다).
export function blockedNotice(states: EstimateStates): string | null {
  const quota = quotaExhaustedMessage(states);
  if (quota !== null) return quota;
  return activeEstimateCount(states) >= MAX_ESTIMATED_CELLS ? ESTIMATE_LIMIT_NOTICE : null;
}

// 한 칸의 버튼이 막혔는가. 이미 자리를 쓴 칸(실패 → 다시 시도)은 상한과 무관하다.
export function blockedReason(states: EstimateStates, key: string): string | null {
  if (isActiveEstimate(states[key])) return null;
  return blockedNotice(states);
}

export function estimateReducer(states: EstimateStates, action: EstimateAction): EstimateStates {
  const current = states[action.key];
  switch (action.type) {
    case "start": {
      // 조회 중·값이 나온 칸은 다시 부르지 않는다. 다시 시도할 수 없는 실패(429·400)도 버튼이 없으니 받지 않는다.
      if (current !== undefined && current.status !== "idle" && !(current.status === "failed" && current.retryable)) {
        return states;
      }
      // 아직 추정하지 않은 칸은 막힌 이유(429·상한)가 있으면 부르지 않는다 — 호출이 쿼터를 더 쓰지 않게 한다.
      if (!isActiveEstimate(current) && blockedNotice(states) !== null) return states;
      const others = activeEstimateCount(states) - (isActiveEstimate(current) ? 1 : 0);
      if (others >= MAX_ESTIMATED_CELLS) return states;
      return { ...states, [action.key]: { status: "loading" } };
    }
    case "done":
      // 조회 중이 아닌 칸에 온 결과는 받지 않는다 — 시간표를 다시 계산한 뒤 늦게 온 응답이다
      if (current?.status !== "loading") return states;
      return { ...states, [action.key]: { status: "done", minutes: action.minutes, queriedAt: action.queriedAt } };
    case "failed":
      if (current?.status !== "loading") return states;
      return {
        ...states,
        [action.key]: {
          status: "failed",
          message: action.message,
          httpStatus: action.httpStatus,
          retryable: isRetryableFailure(action.httpStatus),
        },
      };
  }
}

export function estimateButtonLabel(state: EstimateState | undefined): string {
  return state?.status === "loading" ? ESTIMATE_LOADING_LABEL : ESTIMATE_BUTTON_LABEL;
}

// 값 한 줄: "약 23분". 카카오가 경로를 못 찾으면 minutes 가 null — 실패가 아니라 "경로 없음"이다.
export function estimateValueLabel(state: EstimateState | undefined): string {
  if (state?.status !== "done") return "";
  return state.minutes === null ? ESTIMATE_NO_ROUTE_LABEL : `약 ${state.minutes}분`;
}

// 기준 한 줄: "버스 포함 · 조회 07:30 기준" — 시간표와 달리 버스까지 넣은 값이고 조회 시각에 따라 달라진다.
export function estimateBasisLabel(queriedAt: string): string {
  return `버스 포함 · 조회 ${formatKstClock(queriedAt)} 기준`;
}

// 실패 한 줄: "조회 실패 · 메시지". 메시지는 서버 detail(429 일일 상한·502 카카오 실패)이나 네트워크 오류 글자다.
export function estimateFailureLabel(state: EstimateState | undefined): string {
  if (state?.status !== "failed") return "";
  return `${ESTIMATE_FAILED_LABEL} · ${state.message}`;
}

// '다시 시도' 버튼을 보이는가 — 429(오늘 한도)·400(입력 오류) 는 다시 눌러도 같은 답이라 숨긴다.
export function estimateHasRetry(state: EstimateState | undefined): boolean {
  return state?.status === "failed" && state.retryable;
}

export function failureMessage(err: unknown): string {
  return err instanceof Error && err.message !== "" ? err.message : ESTIMATE_FALLBACK_MESSAGE;
}
