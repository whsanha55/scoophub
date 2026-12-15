// 후보지 × 켜진 목적지의 구간 값. 통계는 서버가 내주고 여기서는 칸마다 어떤 값을 보일지만 고른다(외부 호출 없음).
import type { Candidate, Confidence, Destination, LegStat } from "../types";

// 구간 값의 출처: 통상 시간(출근 슬롯 표본) · 임시값("지금 측정") · 자차 예측
export type LegValueKind = "typical" | "temp" | "prediction";

interface LegBase {
  destination: Destination;
  stat: LegStat | undefined;
}

// 값이 없는 구간(통상 시간·임시값·예측 모두 없음). 칸에는 "미측정"으로 보인다.
export interface MissingLeg extends LegBase {
  kind: "missing";
}

export interface ValueLeg extends LegBase {
  kind: LegValueKind;
  // 편도 시간(분)
  minutes: number;
  // 편도 요금(원)
  fareWon: number | null;
  errorMinutes: number | null;
  sampleCount: number;
  confidence: Confidence | null;
  arrivalOver: boolean;
  // 목적지의 편도 최대 허용 시간을 넘었다
  limitExceeded: boolean;
}

export type Leg = MissingLeg | ValueLeg;

// 표의 한 줄: 후보지와 켜진 목적지 순서의 구간 값.
export interface CandidateLegs {
  candidate: Candidate;
  legs: Leg[];
}

function legKey(candidateId: number, destinationId: number): string {
  return `${candidateId}:${destinationId}`;
}

// 구간 값: 대중교통은 통상 시간(표본) → 임시값("지금 측정") 순, 자차는 예측. 그 밖에는 값이 없다.
function resolveLeg(destination: Destination, stat: LegStat | undefined): Leg {
  if (destination.mode === "CAR") {
    // 자차 구간 행은 대중교통 집계가 비어 있고 예측(prediction)만 담고 있다. 예측이 아직 없으면 null 이다.
    const prediction = stat?.prediction ?? null;
    if (prediction === null) return { destination, kind: "missing", stat };
    return valueLeg(destination, stat, "prediction", prediction.minutes, prediction.fare_won);
  }
  if (stat === undefined) return { destination, kind: "missing", stat };
  if (stat.sample_count > 0 && stat.minutes !== null) {
    return {
      destination,
      kind: "typical",
      stat,
      minutes: stat.minutes,
      fareWon: stat.fare_won,
      errorMinutes: stat.error_minutes,
      sampleCount: stat.sample_count,
      confidence: stat.confidence,
      arrivalOver: stat.arrival_over,
      limitExceeded: destination.max_minutes !== null && stat.minutes > destination.max_minutes,
    };
  }
  // 표본이 없는 첫날에는 "지금 측정" 값을 임시로 쓴다(통상 시간 계산에는 넣지 않는다).
  if (stat.temp_minutes !== null) {
    return valueLeg(destination, stat, "temp", stat.temp_minutes, stat.temp_fare_won);
  }
  return { destination, kind: "missing", stat };
}

// 임시값·예측은 출근 슬롯 표본이 아니라서 오차·신뢰도가 없다.
function valueLeg(
  destination: Destination,
  stat: LegStat | undefined,
  kind: "temp" | "prediction",
  minutes: number,
  fareWon: number | null,
): ValueLeg {
  return {
    destination,
    kind,
    stat,
    minutes,
    fareWon,
    errorMinutes: null,
    sampleCount: 0,
    confidence: null,
    arrivalOver: false,
    limitExceeded: destination.max_minutes !== null && minutes > destination.max_minutes,
  };
}

// 후보지마다(입력 순서 그대로) 켜진 목적지의 구간 값을 모은다. 꺼진 목적지는 뺀다(서버 통계에도 없다).
export function candidateLegs(destinations: Destination[], candidates: Candidate[], stats: LegStat[]): CandidateLegs[] {
  const enabled = destinations.filter((destination) => destination.enabled);
  const statsByKey = new Map(stats.map((stat) => [legKey(stat.candidate_id, stat.destination_id), stat]));
  return candidates.map((candidate) => ({
    candidate,
    legs: enabled.map((destination) => resolveLeg(destination, statsByKey.get(legKey(candidate.id, destination.id)))),
  }));
}
