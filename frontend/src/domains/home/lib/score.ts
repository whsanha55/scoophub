// 사는곳 비교 점수(기획서 5.2~5.3). 통계는 서버가 내주고 여기서는 점수만 낸다(외부 호출 없음).
// 계산 순서는 참조 구현(plans/scoophub-home-compare-score-model.py)과 같다 — 테스트가 같은 값을 기대한다.
import type { Candidate, Confidence, Destination, LegStat } from "../types";

const TIME_FULL_MINUTES = 30; // 하루 왕복 30분까지는 5.0
const TIME_STEP_MINUTES = 30; // 30분마다
const TIME_STEP_SCORE = 1.0; // 1.0씩 뺀다
const MIN_SCORE = 0.5;
const COST_FULL_RATIO = 0.8; // 예산의 80%까지는 5.0
const COST_PAR_RATIO = 1.0; // 예산과 같으면 3.0
const COST_FLOOR_RATIO = 1.2; // 120%까지 선형, 그 위는 1.0
const COST_FULL_SCORE = 5.0;
const COST_PAR_SCORE = 3.0;
const COST_FLOOR_SCORE = 1.0;

export const WEEKS_PER_MONTH = 52 / 12; // 주당 비용 → 월 비용
export const DAYS_PER_WEEK = 5; // "하루 왕복 평균" 환산 기준(주 5일)
export const WON_PER_WAN = 10_000;
export const LIMIT_PENALTY_PER_DESTINATION = 0.5; // 한계 초과 목적지마다
export const LIMIT_PENALTY_MAX = 1.5; // 감점 상한
export const TIE_MARGIN = 0.3; // 종합 평점 차이가 이보다 작으면 동률
export const DEFAULT_BUDGET_FACTOR = 1.25; // 예산이 없으면 최저가 × 1.25
// 평점 가중치 기본값(시간·비용·주거)
export const DEFAULT_WEIGHTS = { time: 0.4, cost: 0.4, home: 0.2 };

interface Weights {
  time: number;
  cost: number;
  home: number;
}

export interface ScoreInput {
  destinations: Destination[];
  candidates: Candidate[];
  // GET /api/home/notes/{id}/stats 응답
  legs: LegStat[];
  weightTime: number;
  weightCost: number;
  weightHome: number;
  // 월 총비용 예산(만원)
  budgetMonthlyWan: number | null;
  // 전월세 전환율(연 %)
  conversionRate: number;
}

// 구간 값의 출처: 통상 시간(출근 슬롯 표본) · 임시값("지금 측정") · 자차 예측
export type LegValueKind = "typical" | "temp" | "prediction";

interface LegBase {
  destination: Destination;
  stat: LegStat | undefined;
}

// 값이 없는 구간(통상 시간·임시값·예측 모두 없음). 이런 구간이 있으면 후보지는 순위 보류다.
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
  // 목적지의 편도 최대 허용 시간을 넘었다(한계 초과 감점)
  limitExceeded: boolean;
}

export type ScoredLeg = MissingLeg | ValueLeg;

export interface ScoredCandidate {
  candidate: Candidate;
  legs: ValueLeg[];
  dailyRoundTripMinutes: number;
  dailyRoundTripError: number;
  // 월 주거 비용(만원)
  housingWan: number;
  // 월 이동 비용(원)
  commuteWon: number;
  totalWon: number;
  totalWan: number;
  budgetRatio: number;
  timeScore: number;
  costScore: number;
  homeScore: number | null;
  penalty: number;
  overall: number;
  // 바로 앞 순위 후보와 종합 평점 차이가 0.3 미만이다
  tieWithPrev: boolean;
}

// 순위 보류 사유: 값이 없는 구간이 있다 | 주거 점수가 없어 쓴 가중치 합이 0 이다
export type HeldReason = "missing_leg" | "no_home_score";

// 점수를 내지 않고 순위표 맨 아래에 두는 후보지(순위 보류)
export interface HeldCandidate {
  candidate: Candidate;
  legs: ScoredLeg[];
  reason: HeldReason;
  // 값이 없는 목적지(reason 이 "missing_leg" 일 때만 있다)
  missing: Destination[];
}

export interface ScoreResult {
  // 점수에 쓴 기준 예산(만원). 점수를 낸 후보가 없으면 null
  budgetWan: number | null;
  // 예산을 안 넣어 최저가 × 1.25 를 썼는가
  budgetIsDefault: boolean;
  ranked: ScoredCandidate[];
  held: HeldCandidate[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// 시간 점수 = 5 − (하루 왕복 평균 − 30) ÷ 30, 0.5~5.0으로 자른다.
export function timeScore(dailyRoundTripMinutes: number): number {
  const over = Math.max(0, dailyRoundTripMinutes - TIME_FULL_MINUTES);
  return clamp(5 - (over / TIME_STEP_MINUTES) * TIME_STEP_SCORE, MIN_SCORE, 5);
}

// 비용 점수 = 예산 대비 월 총비용 비율. 구간별 선형(80%→5.0, 100%→3.0, 120%→1.0).
export function costScore(ratio: number): number {
  if (ratio <= COST_FULL_RATIO) return COST_FULL_SCORE;
  if (ratio <= COST_PAR_RATIO) {
    const span = COST_PAR_RATIO - COST_FULL_RATIO;
    return COST_FULL_SCORE - (COST_FULL_SCORE - COST_PAR_SCORE) * (ratio - COST_FULL_RATIO) / span;
  }
  if (ratio <= COST_FLOOR_RATIO) {
    const span = COST_FLOOR_RATIO - COST_PAR_RATIO;
    return COST_PAR_SCORE - (COST_PAR_SCORE - COST_FLOOR_SCORE) * (ratio - COST_PAR_RATIO) / span;
  }
  return COST_FLOOR_SCORE;
}

// 월 주거 비용(만원) = 월세 + 관리비 + 보증금 × 전환율 / 100 / 12
export function monthlyHousingWan(candidate: Candidate, conversionRate: number): number {
  return candidate.rent_wan + candidate.fee_wan + (candidate.deposit_wan * conversionRate) / 100 / 12;
}

function legKey(candidateId: number, destinationId: number): string {
  return `${candidateId}:${destinationId}`;
}

// 구간 값: 대중교통은 통상 시간(표본) → 임시값("지금 측정") 순, 자차는 예측. 그 밖에는 값이 없다.
function resolveLeg(destination: Destination, stat: LegStat | undefined): ScoredLeg {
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

// 방문 1회 비용(원) = 편도 요금 × 2 + 주차비(자차 목적지만, 방문 1회당 한 번).
// 요금을 재지 못한 구간(fareWon null)은 비용 없음(0원)으로 두고 상세에 "요금 미측정"으로 알린다.
function costPerVisit(leg: ValueLeg): number {
  const parking = leg.destination.mode === "CAR" ? leg.destination.parking_won ?? 0 : 0;
  return (leg.fareWon ?? 0) * 2 + parking;
}

// 후보지의 구간 값들을 모아 비용·하루 왕복·감점을 구한다(모든 구간에 값이 있다).
function evaluateCandidate(candidate: Candidate, legs: ValueLeg[], conversionRate: number) {
  let weeklyMinutes = 0;
  let dailyError = 0;
  let monthlyCommuteWon = 0;
  let penalty = 0;
  for (const leg of legs) {
    const visits = leg.destination.visits_per_week;
    weeklyMinutes += 2 * leg.minutes * visits;
    dailyError += (leg.errorMinutes ?? 0) * 2 * visits;
    monthlyCommuteWon += costPerVisit(leg) * visits * WEEKS_PER_MONTH;
    if (leg.limitExceeded) penalty += LIMIT_PENALTY_PER_DESTINATION;
  }
  const housingWan = monthlyHousingWan(candidate, conversionRate);
  const totalWon = housingWan * WON_PER_WAN + monthlyCommuteWon;
  return {
    candidate,
    legs,
    dailyRoundTripMinutes: weeklyMinutes / DAYS_PER_WEEK,
    dailyRoundTripError: dailyError / DAYS_PER_WEEK,
    housingWan,
    commuteWon: monthlyCommuteWon,
    totalWon,
    penalty: Math.min(penalty, LIMIT_PENALTY_MAX),
  };
}

// 후보가 종합 평점에 쓰는 가중치의 합. 주거 점수가 없으면 주거 항목을 빼고 가중치를 재정규화한다.
function effectiveWeightSum(home: number | null, weights: Weights): number {
  return weights.time + weights.cost + (home !== null ? weights.home : 0);
}

// 종합 평점 = (w시간×시간 + w비용×비용 + w주거×주거) ÷ (쓴 가중치 합) − 감점, 최소 0.5.
// 쓴 가중치 합은 0 이 아니어야 한다 — 0 인 후보(주거 가중치만 있는데 주거 점수가 없다)는 scoreCandidates 가
// 점수를 매기지 않고 순위 보류로 뺀다.
function overallScore(time: number, cost: number, home: number | null, weights: Weights, penalty: number): number {
  let parts = weights.time * time + weights.cost * cost;
  if (home !== null) parts += weights.home * home;
  return Math.max(MIN_SCORE, parts / effectiveWeightSum(home, weights) - penalty);
}

export function scoreCandidates(input: ScoreInput): ScoreResult {
  const { weightTime, weightCost, weightHome, budgetMonthlyWan } = input;
  // 꺼진 목적지는 점수 계산에서 뺀다(서버 통계에도 없다).
  const destinations = input.destinations.filter((destination) => destination.enabled);
  const statsByKey = new Map(input.legs.map((stat) => [legKey(stat.candidate_id, stat.destination_id), stat]));
  const evaluated: Array<ReturnType<typeof evaluateCandidate>> = [];
  const held: HeldCandidate[] = [];
  for (const candidate of input.candidates) {
    const legs = destinations.map((destination) =>
      resolveLeg(destination, statsByKey.get(legKey(candidate.id, destination.id))),
    );
    const valueLegs = legs.filter((leg): leg is ValueLeg => leg.kind !== "missing");
    // 구간을 빼고 합치면 하루 왕복이 줄어 그 후보가 유리해지므로 점수를 내지 않는다.
    if (valueLegs.length !== legs.length) {
      const missing = legs.flatMap((leg) => (leg.kind === "missing" ? [leg.destination] : []));
      held.push({ candidate, legs, reason: "missing_leg", missing });
      continue;
    }
    evaluated.push(evaluateCandidate(candidate, valueLegs, input.conversionRate));
  }
  // 사용자 가중치의 합이 0 이면(슬라이더를 모두 0으로 둔 경우 — 서버가 그런 저장을 막지만 옛 노트가 있을 수 있다)
  // 기본 가중치로 계산한다.
  const userWeightSum = weightTime + weightCost + weightHome;
  const weights: Weights =
    userWeightSum <= 0 ? DEFAULT_WEIGHTS : { time: weightTime, cost: weightCost, home: weightHome };
  const rankable: Array<ReturnType<typeof evaluateCandidate>> = [];
  for (const e of evaluated) {
    // 쓴 가중치 합이 0 인 후보(주거 가중치만 있는데 주거 점수가 없다)는 점수를 낼 수 없다 —
    // 기본 가중치로 몰래 점수를 매기지 않고 순위 보류로 둔다.
    if (effectiveWeightSum(e.candidate.home_score, weights) === 0) {
      held.push({ candidate: e.candidate, legs: e.legs, reason: "no_home_score", missing: [] });
      continue;
    }
    rankable.push(e);
  }
  // 예산을 안 넣었으면 점수를 낼 후보 중 최저 월 총비용 × 1.25 를 기준으로 삼는다.
  const minTotalWon = rankable.length > 0 ? Math.min(...rankable.map((e) => e.totalWon)) : null;
  const budgetIsDefault = budgetMonthlyWan === null;
  const budgetWan = budgetIsDefault
    ? minTotalWon === null ? null : (DEFAULT_BUDGET_FACTOR * minTotalWon) / WON_PER_WAN
    : budgetMonthlyWan;

  const ranked = rankable.map((e) => {
    const budgetRatio = budgetWan === null ? Number.NaN : e.totalWon / (budgetWan * WON_PER_WAN);
    const time = timeScore(e.dailyRoundTripMinutes);
    const cost = costScore(budgetRatio);
    return {
      ...e,
      totalWan: e.totalWon / WON_PER_WAN,
      budgetRatio,
      timeScore: time,
      costScore: cost,
      homeScore: e.candidate.home_score,
      overall: overallScore(time, cost, e.candidate.home_score, weights, e.penalty),
      tieWithPrev: false,
    };
  });
  // 순위 보류도 입력 순서를 지킨다(값이 없는 구간의 보류가 먼저 모였으므로 다시 후보지 순으로 놓는다).
  const order = new Map(input.candidates.map((candidate, index) => [candidate.id, index]));
  held.sort((a, b) => (order.get(a.candidate.id) ?? 0) - (order.get(b.candidate.id) ?? 0));
  // 종합 평점 순. 점수가 같으면 입력 순서를 지킨다(sort는 안정적이다).
  ranked.sort((a, b) => b.overall - a.overall);
  ranked.forEach((current, index) => {
    if (index === 0) return;
    current.tieWithPrev = ranked[index - 1].overall - current.overall < TIE_MARGIN;
  });

  return {
    budgetWan,
    budgetIsDefault,
    ranked,
    held,
  };
}
