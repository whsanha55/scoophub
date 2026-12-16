// '—' 칸(지하철로 이어지지 않음)의 대중교통 추정 — 상태 전이·글자·한 번에 추정하는 칸 수 상한.
// 카카오 대중교통(버스 포함)은 누른 칸만, 화면이 요청할 때만 부른다. 조회 시각에 따라 값이 달라지고 호출당 쿼터를 쓰기 때문이다.
// 컴포넌트의 효과·상태는 node:test 로 돌릴 수 없어서, 판단은 이 파일에 두고 화면은 결과를 옮기기만 한다.
import { formatKstClock } from "./format";

// 한 번에 추정하는(조회 중·값·실패) 칸 수 상한 — 요청당 상한. 넘으면 버튼을 막는다.
export const MAX_ESTIMATED_CELLS = 10;

export const ESTIMATE_BUTTON_LABEL = "대중교통 추정 보기";
export const ESTIMATE_LOADING_LABEL = "조회 중…";
export const ESTIMATE_FAILED_LABEL = "조회 실패";
export const ESTIMATE_RETRY_LABEL = "다시 시도";
export const ESTIMATE_NO_ROUTE_LABEL = "대중교통 경로 없음";
export const ESTIMATE_BLOCKED_TITLE = `한 번에 ${MAX_ESTIMATED_CELLS}칸까지 추정할 수 있어요`;
export const ESTIMATE_FALLBACK_MESSAGE = "대중교통 추정에 실패했습니다";

// 칸 하나의 추정 상태. 값이 있으면 조회 시각(queriedAt)을 함께 둔다 — "조회 HH:MM 기준"으로 보인다.
export type EstimateState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; minutes: number | null; queriedAt: string }
  | { status: "failed"; message: string };

// 칸 이름표(cellKey) → 상태. 시간표를 다시 계산하면 빈 상태로 시작한다.
export type EstimateStates = Readonly<Record<string, EstimateState>>;

export type EstimateAction =
  | { type: "start"; key: string }
  | { type: "done"; key: string; minutes: number | null; queriedAt: string }
  | { type: "failed"; key: string; message: string };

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

// 아직 추정하지 않은 칸의 버튼을 막는 이유. null 이면 누를 수 있다. 이미 자리를 쓴 칸(실패 → 다시 시도)은 막지 않는다.
export function blockedReason(states: EstimateStates, key: string): string | null {
  if (isActiveEstimate(states[key])) return null;
  return activeEstimateCount(states) >= MAX_ESTIMATED_CELLS ? ESTIMATE_BLOCKED_TITLE : null;
}

export function estimateReducer(states: EstimateStates, action: EstimateAction): EstimateStates {
  const current = states[action.key];
  switch (action.type) {
    case "start": {
      // 조회 중·값이 나온 칸은 다시 부르지 않는다. 실패한 칸의 다시 시도는 제자리에서 다시 조회한다.
      if (current !== undefined && current.status !== "idle" && current.status !== "failed") return states;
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
      return { ...states, [action.key]: { status: "failed", message: action.message } };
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

export function failureMessage(err: unknown): string {
  return err instanceof Error && err.message !== "" ? err.message : ESTIMATE_FALLBACK_MESSAGE;
}
