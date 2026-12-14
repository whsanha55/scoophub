// 순위표의 공통 부분. 넓은 화면(표 모양)과 좁은 화면(카드)가 같이 쓴다.
import { isMeasuring } from "../lib/format";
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

// 순위 옆에 "측정 중" 표시를 붙일 후보인가(기획서 4.2절): 임시값("지금 측정")으로 점수를 낸 구간이 있거나,
// 통상 시간 구간 중 표본이 모자라 신뢰도가 "측정 중"(n < 4)인 것이 있다. 자차 예측은 표본·신뢰도가 없어서 해당하지 않는다.
export function hasMeasuringLeg(legs: ValueLeg[]): boolean {
  return legs.some(
    (leg) => leg.kind === "temp" || (leg.kind === "typical" && isMeasuring(leg.confidence, leg.sampleCount)),
  );
}
