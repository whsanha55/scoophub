// 순위표의 공통 부분. 넓은 화면(표 모양)과 좁은 화면(카드)가 같이 쓴다.
import type { ScoreResult, ValueLeg } from "../lib/score";
import type { Destination } from "../types";

export interface RankingViewProps {
  score: ScoreResult;
  // 켜진 목적지(열 순서)
  destinations: Destination[];
  selectedCandidateId: number | null;
  onSelect: (candidateId: number) => void;
}

export const SELECTED_CLASS = "bg-muted";
export const FOCUS_CLASS =
  "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

export function isSelected(selectedCandidateId: number | null, candidateId: number): boolean {
  return candidateId === selectedCandidateId;
}

// 임시값("지금 측정")으로 점수를 낸 후보는 순위 옆에 주의 표시를 붙인다.
export function hasTempLeg(legs: ValueLeg[]): boolean {
  return legs.some((leg) => leg.kind === "temp");
}
