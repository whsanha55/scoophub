import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/alias-hooks.mjs";

// 사는곳 비교 점수(기획서 5.2~5.3) 검증. 기대값은 손계산하지 않고 참조 구현
// ~/workspace/plans/scoophub-home-compare-score-model.py 를 돌려 얻었다.
// 시나리오 입력은 API 모양(목적지·후보지·구간 통계)이고, 빈 필드는 아래 기본값이 채운다.
// 기대값 블록(마커 사이)은 "시나리오" 구간의 REFERENCE_SCENARIOS 를 참조 구현 evaluate() 로 돌려 만든다:
//  - 참조 구현은 시트에서 가중치를 받지 못하니 DEFAULTS["weights"] 를 시나리오의 가중치로 잠시 바꿔 쓴다.
//  - 통상 시간 구간은 (분·표본 수) 가 같은 통계가 나오도록 표본을 [분]×n 으로 만든다(오차는 최소 ±2분).
//  - 요금 null(요금 미측정)은 참조 구현이 곱하지 못하니 0 으로 바꿔 계산한다.
//  - 쓴 가중치 합이 0 인 후보는 참조 구현이 0 으로 나누다 실패하니 시트에서 빼고 순위 보류(no_home_score)로 적는다.
// 별칭·확장자 없는 import 는 alias-hooks 가 훅에 연결한 뒤 동적으로 가져온다(format 이 score 의 상수를 쓴다).
const { costScore, scoreCandidates, timeScore } = await import("../src/domains/home/lib/score.ts");
const { heldReasonText } = await import("../src/domains/home/lib/format.ts");

// ── 시나리오 (기대값 생성기가 읽는 구간 시작) ──
const SETTINGS = { weightTime: 0.4, weightCost: 0.4, weightHome: 0.2, budgetMonthlyWan: 150, conversionRate: 4.5 };

const destination = (d) => ({
  place_name: "", address: "", lat: 0, lng: 0, arrive_time: "08:30", max_minutes: null, mode: "TRANSIT",
  parking_won: null, enabled: true, sort_order: 0, ...d,
});
const candidate = (c) => ({
  kind: "APARTMENT", place_name: "", address: "", lat: 0, lng: 0, home_score: null, memo: "", sort_order: 0, ...c,
});
// 구간 통계의 빈 값. 서버는 모든 구간(후보지 × 켜진 목적지)에 행을 만들고, 표본이 없으면 분·표본 값이 비어 있다.
const NO_SAMPLE = {
  minutes: null, error_minutes: null, sample_count: 0, confidence: null, arrival_over: false, min_minutes: null,
  max_minutes: null, fare_won: null, summary: null, landing_url: null, temp_minutes: null, temp_fare_won: null,
  temp_summary: null, temp_landing_url: null, temp_measured_at: null, prediction: null,
};
const transit = (leg) => ({ ...NO_SAMPLE, mode: "TRANSIT", ...leg });
// 자차 구간은 대중교통 집계가 비어 있고 prediction(예측 한 건)만 있다. 예측이 없으면 prediction 이 null이다.
const car = (leg) => ({ ...NO_SAMPLE, mode: "CAR", ...leg });
const prediction = (minutes, fare_won) => ({
  minutes, fare_won, distance_m: 24200, summary: "자차 주행 24.2km", measured_at: "2026-12-14T23:30:00Z", measured_date: "2026-12-16",
});

// 기획서 5.4 예시. 목적지 1(회사, 주 4회·60분 이내)·2(본사, 주 1회), 구간은 모두 표본 8개의 통상 시간이다.
const EXAMPLE = {
  settings: SETTINGS,
  destinations: [
    destination({ id: 1, name: "회사", visits_per_week: 4, max_minutes: 60 }),
    destination({ id: 2, name: "본사", visits_per_week: 1 }),
  ],
  candidates: [
    candidate({ id: 1, name: "판교 백현동 아파트", deposit_wan: 30000, rent_wan: 0, fee_wan: 15, home_score: 4 }),
    candidate({ id: 2, name: "서초 반포동 빌라", deposit_wan: 5000, rent_wan: 60, fee_wan: 10, home_score: 3.5 }),
    candidate({ id: 3, name: "용인 수지 다세대", deposit_wan: 20000, rent_wan: 0, fee_wan: 8, home_score: 4.5 }),
  ],
  legs: [
    transit({ candidate_id: 1, destination_id: 1, minutes: 22, error_minutes: 2, sample_count: 8, confidence: "NORMAL", fare_won: 1250 }),
    transit({ candidate_id: 1, destination_id: 2, minutes: 38, error_minutes: 2, sample_count: 8, confidence: "NORMAL", fare_won: 1750 }),
    transit({ candidate_id: 2, destination_id: 1, minutes: 41.5, error_minutes: 2, sample_count: 8, confidence: "NORMAL", fare_won: 1750 }),
    transit({ candidate_id: 2, destination_id: 2, minutes: 17, error_minutes: 2, sample_count: 8, confidence: "NORMAL", fare_won: 1400 }),
    transit({ candidate_id: 3, destination_id: 1, minutes: 63.5, error_minutes: 2, sample_count: 8, confidence: "NORMAL", fare_won: 1750, arrival_over: true }),
    transit({ candidate_id: 3, destination_id: 2, minutes: 47, error_minutes: 2, sample_count: 8, confidence: "NORMAL", fare_won: 1750 }),
  ],
};

// 예산 없음 → 기준액은 점수를 낸 후보 중 최저 월 총비용 × 1.25.
const NO_BUDGET = { ...EXAMPLE, settings: { ...SETTINGS, budgetMonthlyWan: null } };
// 1위의 주거 점수만 없앤다 → 주거 항목을 빼고 가중치를 재정규화.
const HOME_MISSING = {
  ...EXAMPLE,
  candidates: [candidate({ ...EXAMPLE.candidates[0], home_score: null }), ...EXAMPLE.candidates.slice(1)],
};
// 값이 하나도 없는 구간(회사)이 있는 후보지 4 → 순위 보류.
const HELD = {
  ...EXAMPLE,
  candidates: [...EXAMPLE.candidates, candidate({ id: 4, name: "미측정 후보지", deposit_wan: 1, rent_wan: 0, fee_wan: 0 })],
  legs: [
    ...EXAMPLE.legs,
    transit({ candidate_id: 4, destination_id: 1 }),
    transit({ candidate_id: 4, destination_id: 2, minutes: 31, error_minutes: 2, sample_count: 4, confidence: "NORMAL", fare_won: 1550 }),
  ],
};
// 자차 목적지(주차비 5,000원/방문)의 예측 값과 대중교통 목적지의 "지금 측정" 임시값.
const CAR_PARKING = {
  settings: SETTINGS,
  destinations: [destination({ id: 1, visits_per_week: 4, max_minutes: 60, mode: "CAR", parking_won: 5000 }), destination({ id: 2, visits_per_week: 1 })],
  candidates: [candidate({ id: 1, deposit_wan: 10000, rent_wan: 0, fee_wan: 0 })],
  legs: [
    car({ candidate_id: 1, destination_id: 1, prediction: prediction(24, 3529) }),
    transit({ candidate_id: 1, destination_id: 2, temp_minutes: 40, temp_fare_won: 1550 }),
  ],
};
// 자차 목적지인데 예측이 없는 후보지 1 → 순위 보류. 후보지 2만 점수를 낸다(예산 없음).
const CAR_MISSING = {
  settings: { ...SETTINGS, budgetMonthlyWan: null },
  destinations: [destination({ id: 1, visits_per_week: 5, mode: "CAR", parking_won: 5000 })],
  candidates: [candidate({ id: 1, deposit_wan: 10000, rent_wan: 0, fee_wan: 0 }), candidate({ id: 2, deposit_wan: 5000, rent_wan: 50, fee_wan: 5 })],
  legs: [car({ candidate_id: 1, destination_id: 1 }), car({ candidate_id: 2, destination_id: 1, prediction: prediction(31, 3000) })],
};
// 목적지 1~4는 한계(10분) 초과, 목적지 5는 한계와 같은 30분(초과 아님). 감점은 4 × 0.5 → 상한 1.5.
const stable = (leg) => transit({ ...leg, error_minutes: 2, sample_count: 10, confidence: "STABLE", fare_won: 0 });
const PENALTY_CAP = {
  settings: { ...SETTINGS, budgetMonthlyWan: 100 },
  destinations: [
    ...[1, 2, 3, 4].map((id) => destination({ id, visits_per_week: 1, max_minutes: 10 })),
    destination({ id: 5, visits_per_week: 1, max_minutes: 30 }),
  ],
  candidates: [candidate({ id: 1, deposit_wan: 0, rent_wan: 0, fee_wan: 0 })],
  legs: [...[1, 2, 3, 4].map((id) => stable({ candidate_id: 1, destination_id: id, minutes: 20 })), stable({ candidate_id: 1, destination_id: 5, minutes: 30 })],
};
// 하루 왕복 평균 경계(편도 임시값 × 2, 주 5회). 주거·이동 비용은 0이다.
const oneTempDestination = (minutesList, rentList, budgetMonthlyWan) => ({
  settings: { ...SETTINGS, budgetMonthlyWan },
  destinations: [destination({ id: 1, visits_per_week: 5 })],
  candidates: minutesList.map((_, i) => candidate({ id: i + 1, deposit_wan: 0, rent_wan: rentList[i], fee_wan: 0 })),
  legs: minutesList.map((minutes, i) => transit({ candidate_id: i + 1, destination_id: 1, temp_minutes: minutes, temp_fare_won: 0 })),
});
const TIME_BOUNDARIES = oneTempDestination([10, 15, 30, 45, 60, 75, 82.5, 100], [0, 0, 0, 0, 0, 0, 0, 0], 100);
// 예산(100만원) 대비 50/80/90/100/110/120/130%. 편도 15분이라 시간 점수는 5.0이다.
const COST_BOUNDARIES = oneTempDestination([15, 15, 15, 15, 15, 15, 15], [50, 80, 90, 100, 110, 120, 130], 100);
// 종합 평점 3.95·3.70·3.45: 1-2위·2-3위는 0.25 차이(동률), 1-3위는 0.5 차이.
const TIE_CHAIN = oneTempDestination([15, 15, 15], [101, 106, 111], 100);
const CUSTOM_WEIGHTS = { ...EXAMPLE, settings: { ...SETTINGS, weightTime: 0.6, weightCost: 0.2, weightHome: 0.2 } };
const WEIGHTS_ZERO = { ...EXAMPLE, settings: { ...SETTINGS, weightTime: 0, weightCost: 0, weightHome: 0 } };
// 꺼진 목적지 3에는 통계 행이 없다(서버는 켜진 목적지만 집계한다).
const DISABLED_DESTINATION = {
  ...EXAMPLE,
  destinations: [...EXAMPLE.destinations, destination({ id: 3, name: "꺼진 목적지", visits_per_week: 5, enabled: false })],
};

// 평점 가중치 {시간 0, 비용 0, 주거 1}: 쓴 가중치가 주거 하나라 종합 평점 = 주거 점수 − 감점.
const HOME_ONLY = { ...SETTINGS, weightTime: 0, weightCost: 0, weightHome: 1 };
const WEIGHTS_HOME_ONLY = {
  settings: HOME_ONLY,
  destinations: [destination({ id: 1, visits_per_week: 4 })],
  candidates: [
    candidate({ id: 1, name: "주거 좋은 먼 집", deposit_wan: 0, rent_wan: 0, fee_wan: 0, home_score: 4.5 }),
    candidate({ id: 2, name: "주거 낮은 가까운 집", deposit_wan: 0, rent_wan: 0, fee_wan: 0, home_score: 3.2 }),
  ],
  legs: [
    transit({ candidate_id: 1, destination_id: 1, temp_minutes: 90, temp_fare_won: 1750 }),
    transit({ candidate_id: 2, destination_id: 1, temp_minutes: 20, temp_fare_won: 1250 }),
  ],
};
// 후보지 2 에는 주거 점수가 없다 → 쓴 가중치 합이 0 이라 점수를 낼 수 없다(순위 보류).
const WEIGHTS_HOME_ONLY_NO_HOME = {
  ...WEIGHTS_HOME_ONLY,
  candidates: [
    WEIGHTS_HOME_ONLY.candidates[0],
    candidate({ id: 2, name: "주거 점수 없는 집", deposit_wan: 0, rent_wan: 0, fee_wan: 0 }),
  ],
};
// 종합 평점 바닥: 하루 왕복 600분(시간 점수 0.5)·예산의 1000배(비용 점수 1.0)·한계 초과 감점 1.5 를 빼면 0.5 미만이다.
const OVERALL_FLOOR = {
  settings: { ...SETTINGS, budgetMonthlyWan: 1 },
  destinations: [1, 2, 3].map((id) => destination({ id, visits_per_week: 5, max_minutes: 10 })),
  candidates: [candidate({ id: 1, deposit_wan: 0, rent_wan: 1000, fee_wan: 0 })],
  legs: [1, 2, 3].map((id) => transit({ candidate_id: 1, destination_id: id, temp_minutes: 100, temp_fare_won: 0 })),
};
// 한계 초과 감점: 임시값 구간(65분 > 60분)과 자차 예측 구간(24분 > 20분)에 각각 −0.5. 후보지 2 는 한계와 같아 감점이 없다.
const PENALTY_TEMP_PREDICTION = {
  settings: SETTINGS,
  destinations: [
    destination({ id: 1, visits_per_week: 4, max_minutes: 60 }),
    destination({ id: 2, visits_per_week: 1, max_minutes: 20, mode: "CAR", parking_won: 5000 }),
  ],
  candidates: [
    candidate({ id: 1, name: "한계 초과", deposit_wan: 10000, rent_wan: 0, fee_wan: 0 }),
    candidate({ id: 2, name: "한계 이내", deposit_wan: 10000, rent_wan: 0, fee_wan: 0 }),
  ],
  legs: [
    transit({ candidate_id: 1, destination_id: 1, temp_minutes: 65, temp_fare_won: 1550 }),
    car({ candidate_id: 1, destination_id: 2, prediction: prediction(24, 3529) }),
    transit({ candidate_id: 2, destination_id: 1, temp_minutes: 60, temp_fare_won: 1550 }),
    car({ candidate_id: 2, destination_id: 2, prediction: prediction(20, 3529) }),
  ],
};
// 동률 경계(주거 가중치만): 종합 평점 0.8 − 0.5 = 0.3 은 "0.3 미만"이 아니라 동률이 아니다.
// 0.21 은 바닥 0.5 로 올라와 0.5 와 동률이다.
const TIE_EXACT = {
  settings: HOME_ONLY,
  destinations: [destination({ id: 1, visits_per_week: 4 })],
  candidates: [
    candidate({ id: 1, name: "주거 0.8", deposit_wan: 0, rent_wan: 0, fee_wan: 0, home_score: 0.8 }),
    candidate({ id: 2, name: "주거 0.5", deposit_wan: 0, rent_wan: 0, fee_wan: 0, home_score: 0.5 }),
    candidate({ id: 3, name: "주거 0.21(바닥 0.5)", deposit_wan: 0, rent_wan: 0, fee_wan: 0, home_score: 0.21 }),
  ],
  legs: [1, 2, 3].map((id) => transit({ candidate_id: id, destination_id: 1, temp_minutes: 30, temp_fare_won: 0 })),
};
// 하루 왕복 오차: 통상 시간 구간(±2분, 주 4회)의 오차만 더하고 임시값 구간(오차 없음, 주 1회)은 더하지 않는다.
const MIXED_ERROR = {
  settings: SETTINGS,
  destinations: [destination({ id: 1, visits_per_week: 4 }), destination({ id: 2, visits_per_week: 1 })],
  candidates: [
    candidate({ id: 1, name: "통상+임시", deposit_wan: 30000, rent_wan: 0, fee_wan: 15, home_score: 4 }),
    candidate({ id: 2, name: "통상+통상", deposit_wan: 5000, rent_wan: 60, fee_wan: 10, home_score: 3.5 }),
  ],
  legs: [
    transit({ candidate_id: 1, destination_id: 1, minutes: 30, error_minutes: 2, sample_count: 4, confidence: "NORMAL", fare_won: 1250 }),
    transit({ candidate_id: 1, destination_id: 2, temp_minutes: 45, temp_fare_won: 1750 }),
    transit({ candidate_id: 2, destination_id: 1, minutes: 22, error_minutes: 2, sample_count: 10, confidence: "STABLE", fare_won: 1250 }),
    transit({ candidate_id: 2, destination_id: 2, minutes: 25, error_minutes: 2, sample_count: 4, confidence: "NORMAL", fare_won: 1400 }),
  ],
};
// 점수가 같은 후보지(1·2·4 — 같은 임시값·같은 월세)는 입력 순서를 지킨다. 3 만 싸서 1위다.
const EQUAL_SCORES = oneTempDestination([15, 15, 15, 15], [100, 100, 50, 100], 100);
// 요금을 재지 못한 구간(fare_won·temp_fare_won null): 비용은 0 으로 계산한다.
// 참조 구현은 요금 없이 곱하지 못하니 기대값은 요금을 0 으로 바꿔 돌린 값이다.
const NULL_FARE = {
  settings: SETTINGS,
  destinations: [destination({ id: 1, visits_per_week: 4 }), destination({ id: 2, visits_per_week: 1 })],
  candidates: [candidate({ id: 1, deposit_wan: 30000, rent_wan: 0, fee_wan: 15, home_score: 4 })],
  legs: [
    transit({ candidate_id: 1, destination_id: 1, minutes: 22, error_minutes: 2, sample_count: 8, confidence: "NORMAL", fare_won: null }),
    transit({ candidate_id: 1, destination_id: 2, temp_minutes: 38, temp_fare_won: null }),
  ],
};

// 참조 구현으로 기대값을 만드는 시나리오. 둘째 값이 있으면 참조 구현의 기본 가중치 대신 그 가중치로 돌린다
// (참조 구현은 시트에서 가중치를 받지 못한다). 가중치 합이 0 인 시나리오(WEIGHTS_ZERO)는 기본 가중치로 계산하니 값을 적지 않는다.
const REFERENCE_SCENARIOS = [
  ["EXAMPLE"],
  ["NO_BUDGET"],
  ["HOME_MISSING"],
  ["HELD"],
  ["CAR_PARKING"],
  ["CAR_MISSING"],
  ["PENALTY_CAP"],
  ["TIME_BOUNDARIES"],
  ["COST_BOUNDARIES"],
  ["TIE_CHAIN"],
  ["CUSTOM_WEIGHTS", { time: 0.6, cost: 0.2, home: 0.2 }],
  ["WEIGHTS_ZERO"],
  ["DISABLED_DESTINATION"],
  ["WEIGHTS_HOME_ONLY", { time: 0, cost: 0, home: 1 }],
  ["WEIGHTS_HOME_ONLY_NO_HOME", { time: 0, cost: 0, home: 1 }],
  ["OVERALL_FLOOR"],
  ["PENALTY_TEMP_PREDICTION"],
  ["TIE_EXACT", { time: 0, cost: 0, home: 1 }],
  ["MIXED_ERROR"],
  ["EQUAL_SCORES"],
  ["NULL_FARE"],
];
// ── 시나리오 (기대값 생성기가 읽는 구간 끝) ──

// ── 참조 구현 기대값 (다음 줄부터 생성 블록) ──
// EXAMPLE
const EXAMPLE_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 50.4, dailyRoundTripError: 4, housingWan: 127.5,
      commuteWon: 58500, totalWon: 1333500, totalWan: 133.35, budgetRatio: 0.889, timeScore: 4.32,
      costScore: 4.11, homeScore: 4, penalty: 0, overall: 4.172, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 22, fareWon: 1250, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 38, fareWon: 1750, limitExceeded: false},
      ],
    },
    {
      id: 2, dailyRoundTripMinutes: 73.2, dailyRoundTripError: 4, housingWan: 88.75,
      commuteWon: 72800, totalWon: 960300, totalWan: 96.03, budgetRatio: 0.6402, timeScore: 3.56,
      costScore: 5, homeScore: 3.5, penalty: 0, overall: 4.124, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "typical", minutes: 41.5, fareWon: 1750, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 17, fareWon: 1400, limitExceeded: false},
      ],
    },
    {
      id: 3, dailyRoundTripMinutes: 120.4, dailyRoundTripError: 4, housingWan: 83,
      commuteWon: 75833.3333333333, totalWon: 905833.3333333334, totalWan: 90.5833333333,
      budgetRatio: 0.6038888889, timeScore: 1.9866666667, costScore: 5, homeScore: 4.5,
      penalty: 0.5, overall: 3.1946666667, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 63.5, fareWon: 1750, limitExceeded: true},
        {destination: 2, kind: "typical", minutes: 47, fareWon: 1750, limitExceeded: false},
      ],
    },
  ],
};

// NO_BUDGET
const NO_BUDGET_EXPECTED =
{
  budgetWan: 113.2291666667, budgetIsDefault: true, held: [],
  ranked: [
    {
      id: 2, dailyRoundTripMinutes: 73.2, dailyRoundTripError: 4, housingWan: 88.75,
      commuteWon: 72800, totalWon: 960300, totalWan: 96.03, budgetRatio: 0.8481030359,
      timeScore: 3.56, costScore: 4.5189696412, homeScore: 3.5, penalty: 0, overall: 3.9315878565,
      tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 41.5, fareWon: 1750, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 17, fareWon: 1400, limitExceeded: false},
      ],
    },
    {
      id: 3, dailyRoundTripMinutes: 120.4, dailyRoundTripError: 4, housingWan: 83,
      commuteWon: 75833.3333333333, totalWon: 905833.3333333334, totalWan: 90.5833333333,
      budgetRatio: 0.8, timeScore: 1.9866666667, costScore: 5, homeScore: 4.5, penalty: 0.5,
      overall: 3.1946666667, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 63.5, fareWon: 1750, limitExceeded: true},
        {destination: 2, kind: "typical", minutes: 47, fareWon: 1750, limitExceeded: false},
      ],
    },
    {
      id: 1, dailyRoundTripMinutes: 50.4, dailyRoundTripError: 4, housingWan: 127.5,
      commuteWon: 58500, totalWon: 1333500, totalWan: 133.35, budgetRatio: 1.177700092,
      timeScore: 4.32, costScore: 1.22299908, homeScore: 4, penalty: 0, overall: 3.017199632,
      tieWithPrev: true,
      legs: [
        {destination: 1, kind: "typical", minutes: 22, fareWon: 1250, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 38, fareWon: 1750, limitExceeded: false},
      ],
    },
  ],
};

// HOME_MISSING
const HOME_MISSING_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 50.4, dailyRoundTripError: 4, housingWan: 127.5,
      commuteWon: 58500, totalWon: 1333500, totalWan: 133.35, budgetRatio: 0.889, timeScore: 4.32,
      costScore: 4.11, homeScore: null, penalty: 0, overall: 4.215, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 22, fareWon: 1250, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 38, fareWon: 1750, limitExceeded: false},
      ],
    },
    {
      id: 2, dailyRoundTripMinutes: 73.2, dailyRoundTripError: 4, housingWan: 88.75,
      commuteWon: 72800, totalWon: 960300, totalWan: 96.03, budgetRatio: 0.6402, timeScore: 3.56,
      costScore: 5, homeScore: 3.5, penalty: 0, overall: 4.124, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "typical", minutes: 41.5, fareWon: 1750, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 17, fareWon: 1400, limitExceeded: false},
      ],
    },
    {
      id: 3, dailyRoundTripMinutes: 120.4, dailyRoundTripError: 4, housingWan: 83,
      commuteWon: 75833.3333333333, totalWon: 905833.3333333334, totalWan: 90.5833333333,
      budgetRatio: 0.6038888889, timeScore: 1.9866666667, costScore: 5, homeScore: 4.5,
      penalty: 0.5, overall: 3.1946666667, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 63.5, fareWon: 1750, limitExceeded: true},
        {destination: 2, kind: "typical", minutes: 47, fareWon: 1750, limitExceeded: false},
      ],
    },
  ],
};

// HELD
const HELD_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, held: [{id: 4, reason: "missing_leg", missing: [1]}],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 50.4, dailyRoundTripError: 4, housingWan: 127.5,
      commuteWon: 58500, totalWon: 1333500, totalWan: 133.35, budgetRatio: 0.889, timeScore: 4.32,
      costScore: 4.11, homeScore: 4, penalty: 0, overall: 4.172, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 22, fareWon: 1250, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 38, fareWon: 1750, limitExceeded: false},
      ],
    },
    {
      id: 2, dailyRoundTripMinutes: 73.2, dailyRoundTripError: 4, housingWan: 88.75,
      commuteWon: 72800, totalWon: 960300, totalWan: 96.03, budgetRatio: 0.6402, timeScore: 3.56,
      costScore: 5, homeScore: 3.5, penalty: 0, overall: 4.124, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "typical", minutes: 41.5, fareWon: 1750, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 17, fareWon: 1400, limitExceeded: false},
      ],
    },
    {
      id: 3, dailyRoundTripMinutes: 120.4, dailyRoundTripError: 4, housingWan: 83,
      commuteWon: 75833.3333333333, totalWon: 905833.3333333334, totalWan: 90.5833333333,
      budgetRatio: 0.6038888889, timeScore: 1.9866666667, costScore: 5, homeScore: 4.5,
      penalty: 0.5, overall: 3.1946666667, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 63.5, fareWon: 1750, limitExceeded: true},
        {destination: 2, kind: "typical", minutes: 47, fareWon: 1750, limitExceeded: false},
      ],
    },
  ],
};

// CAR_PARKING
const CAR_PARKING_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 54.4, dailyRoundTripError: 0, housingWan: 37.5,
      commuteWon: 222438.6666666667, totalWon: 597438.6666666666, totalWan: 59.7438666667,
      budgetRatio: 0.3982924444, timeScore: 4.1866666667, costScore: 5, homeScore: null, penalty: 0,
      overall: 4.5933333333, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "prediction", minutes: 24, fareWon: 3529, limitExceeded: false},
        {destination: 2, kind: "temp", minutes: 40, fareWon: 1550, limitExceeded: false},
      ],
    },
  ],
};

// CAR_MISSING
const CAR_MISSING_EXPECTED =
{
  budgetWan: 121.9791666667, budgetIsDefault: true,
  held: [{id: 1, reason: "missing_leg", missing: [1]}],
  ranked: [
    {
      id: 2, dailyRoundTripMinutes: 62, dailyRoundTripError: 0, housingWan: 73.75,
      commuteWon: 238333.3333333333, totalWon: 975833.3333333333, totalWan: 97.5833333333,
      budgetRatio: 0.8, timeScore: 3.9333333333, costScore: 5, homeScore: null, penalty: 0,
      overall: 4.4666666667, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "prediction", minutes: 31, fareWon: 3000, limitExceeded: false},
      ],
    },
  ],
};

// PENALTY_CAP
const PENALTY_CAP_EXPECTED =
{
  budgetWan: 100, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 44, dailyRoundTripError: 4, housingWan: 0, commuteWon: 0,
      totalWon: 0, totalWan: 0, budgetRatio: 0, timeScore: 4.5333333333, costScore: 5,
      homeScore: null, penalty: 1.5, overall: 3.2666666667, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 20, fareWon: 0, limitExceeded: true},
        {destination: 2, kind: "typical", minutes: 20, fareWon: 0, limitExceeded: true},
        {destination: 3, kind: "typical", minutes: 20, fareWon: 0, limitExceeded: true},
        {destination: 4, kind: "typical", minutes: 20, fareWon: 0, limitExceeded: true},
        {destination: 5, kind: "typical", minutes: 30, fareWon: 0, limitExceeded: false},
      ],
    },
  ],
};

// TIME_BOUNDARIES
const TIME_BOUNDARIES_EXPECTED =
{
  budgetWan: 100, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 20, dailyRoundTripError: 0, housingWan: 0, commuteWon: 0,
      totalWon: 0, totalWan: 0, budgetRatio: 0, timeScore: 5, costScore: 5, homeScore: null,
      penalty: 0, overall: 5, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 10, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 2, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 0, commuteWon: 0,
      totalWon: 0, totalWan: 0, budgetRatio: 0, timeScore: 5, costScore: 5, homeScore: null,
      penalty: 0, overall: 5, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 3, dailyRoundTripMinutes: 60, dailyRoundTripError: 0, housingWan: 0, commuteWon: 0,
      totalWon: 0, totalWan: 0, budgetRatio: 0, timeScore: 4, costScore: 5, homeScore: null,
      penalty: 0, overall: 4.5, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 30, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 4, dailyRoundTripMinutes: 90, dailyRoundTripError: 0, housingWan: 0, commuteWon: 0,
      totalWon: 0, totalWan: 0, budgetRatio: 0, timeScore: 3, costScore: 5, homeScore: null,
      penalty: 0, overall: 4, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 45, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 5, dailyRoundTripMinutes: 120, dailyRoundTripError: 0, housingWan: 0, commuteWon: 0,
      totalWon: 0, totalWan: 0, budgetRatio: 0, timeScore: 2, costScore: 5, homeScore: null,
      penalty: 0, overall: 3.5, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 60, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 6, dailyRoundTripMinutes: 150, dailyRoundTripError: 0, housingWan: 0, commuteWon: 0,
      totalWon: 0, totalWan: 0, budgetRatio: 0, timeScore: 1, costScore: 5, homeScore: null,
      penalty: 0, overall: 3, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 75, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 7, dailyRoundTripMinutes: 165, dailyRoundTripError: 0, housingWan: 0, commuteWon: 0,
      totalWon: 0, totalWan: 0, budgetRatio: 0, timeScore: 0.5, costScore: 5, homeScore: null,
      penalty: 0, overall: 2.75, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "temp", minutes: 82.5, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 8, dailyRoundTripMinutes: 200, dailyRoundTripError: 0, housingWan: 0, commuteWon: 0,
      totalWon: 0, totalWan: 0, budgetRatio: 0, timeScore: 0.5, costScore: 5, homeScore: null,
      penalty: 0, overall: 2.75, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "temp", minutes: 100, fareWon: 0, limitExceeded: false},
      ],
    },
  ],
};

// COST_BOUNDARIES
const COST_BOUNDARIES_EXPECTED =
{
  budgetWan: 100, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 50, commuteWon: 0,
      totalWon: 500000, totalWan: 50, budgetRatio: 0.5, timeScore: 5, costScore: 5, homeScore: null,
      penalty: 0, overall: 5, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 2, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 80, commuteWon: 0,
      totalWon: 800000, totalWan: 80, budgetRatio: 0.8, timeScore: 5, costScore: 5, homeScore: null,
      penalty: 0, overall: 5, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 3, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 90, commuteWon: 0,
      totalWon: 900000, totalWan: 90, budgetRatio: 0.9, timeScore: 5, costScore: 4, homeScore: null,
      penalty: 0, overall: 4.5, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 4, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 100, commuteWon: 0,
      totalWon: 1000000, totalWan: 100, budgetRatio: 1, timeScore: 5, costScore: 3, homeScore: null,
      penalty: 0, overall: 4, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 5, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 110, commuteWon: 0,
      totalWon: 1100000, totalWan: 110, budgetRatio: 1.1, timeScore: 5, costScore: 2,
      homeScore: null, penalty: 0, overall: 3.5, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 6, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 120, commuteWon: 0,
      totalWon: 1200000, totalWan: 120, budgetRatio: 1.2, timeScore: 5, costScore: 1,
      homeScore: null, penalty: 0, overall: 3, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 7, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 130, commuteWon: 0,
      totalWon: 1300000, totalWan: 130, budgetRatio: 1.3, timeScore: 5, costScore: 1,
      homeScore: null, penalty: 0, overall: 3, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
  ],
};

// TIE_CHAIN
const TIE_CHAIN_EXPECTED =
{
  budgetWan: 100, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 101, commuteWon: 0,
      totalWon: 1010000, totalWan: 101, budgetRatio: 1.01, timeScore: 5, costScore: 2.9,
      homeScore: null, penalty: 0, overall: 3.95, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 2, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 106, commuteWon: 0,
      totalWon: 1060000, totalWan: 106, budgetRatio: 1.06, timeScore: 5, costScore: 2.4,
      homeScore: null, penalty: 0, overall: 3.7, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 3, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 111, commuteWon: 0,
      totalWon: 1110000, totalWan: 111, budgetRatio: 1.11, timeScore: 5, costScore: 1.9,
      homeScore: null, penalty: 0, overall: 3.45, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
  ],
};

// CUSTOM_WEIGHTS
const CUSTOM_WEIGHTS_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 50.4, dailyRoundTripError: 4, housingWan: 127.5,
      commuteWon: 58500, totalWon: 1333500, totalWan: 133.35, budgetRatio: 0.889, timeScore: 4.32,
      costScore: 4.11, homeScore: 4, penalty: 0, overall: 4.214, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 22, fareWon: 1250, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 38, fareWon: 1750, limitExceeded: false},
      ],
    },
    {
      id: 2, dailyRoundTripMinutes: 73.2, dailyRoundTripError: 4, housingWan: 88.75,
      commuteWon: 72800, totalWon: 960300, totalWan: 96.03, budgetRatio: 0.6402, timeScore: 3.56,
      costScore: 5, homeScore: 3.5, penalty: 0, overall: 3.836, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 41.5, fareWon: 1750, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 17, fareWon: 1400, limitExceeded: false},
      ],
    },
    {
      id: 3, dailyRoundTripMinutes: 120.4, dailyRoundTripError: 4, housingWan: 83,
      commuteWon: 75833.3333333333, totalWon: 905833.3333333334, totalWan: 90.5833333333,
      budgetRatio: 0.6038888889, timeScore: 1.9866666667, costScore: 5, homeScore: 4.5,
      penalty: 0.5, overall: 2.592, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 63.5, fareWon: 1750, limitExceeded: true},
        {destination: 2, kind: "typical", minutes: 47, fareWon: 1750, limitExceeded: false},
      ],
    },
  ],
};

// WEIGHTS_ZERO
// 기대값은 EXAMPLE_EXPECTED 와 같다.

// DISABLED_DESTINATION
// 기대값은 EXAMPLE_EXPECTED 와 같다.

// WEIGHTS_HOME_ONLY
const WEIGHTS_HOME_ONLY_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 144, dailyRoundTripError: 0, housingWan: 0,
      commuteWon: 60666.6666666667, totalWon: 60666.6666666667, totalWan: 6.0666666667,
      budgetRatio: 0.0404444444, timeScore: 1.2, costScore: 5, homeScore: 4.5, penalty: 0,
      overall: 4.5, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 90, fareWon: 1750, limitExceeded: false},
      ],
    },
    {
      id: 2, dailyRoundTripMinutes: 32, dailyRoundTripError: 0, housingWan: 0,
      commuteWon: 43333.3333333333, totalWon: 43333.3333333333, totalWan: 4.3333333333,
      budgetRatio: 0.0288888889, timeScore: 4.9333333333, costScore: 5, homeScore: 3.2, penalty: 0,
      overall: 3.2, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 20, fareWon: 1250, limitExceeded: false},
      ],
    },
  ],
};

// WEIGHTS_HOME_ONLY_NO_HOME
const WEIGHTS_HOME_ONLY_NO_HOME_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, held: [{id: 2, reason: "no_home_score", missing: []}],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 144, dailyRoundTripError: 0, housingWan: 0,
      commuteWon: 60666.6666666667, totalWon: 60666.6666666667, totalWan: 6.0666666667,
      budgetRatio: 0.0404444444, timeScore: 1.2, costScore: 5, homeScore: 4.5, penalty: 0,
      overall: 4.5, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 90, fareWon: 1750, limitExceeded: false},
      ],
    },
  ],
};

// OVERALL_FLOOR
const OVERALL_FLOOR_EXPECTED =
{
  budgetWan: 1, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 600, dailyRoundTripError: 0, housingWan: 1000, commuteWon: 0,
      totalWon: 10000000, totalWan: 1000, budgetRatio: 1000, timeScore: 0.5, costScore: 1,
      homeScore: null, penalty: 1.5, overall: 0.5, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 100, fareWon: 0, limitExceeded: true},
        {destination: 2, kind: "temp", minutes: 100, fareWon: 0, limitExceeded: true},
        {destination: 3, kind: "temp", minutes: 100, fareWon: 0, limitExceeded: true},
      ],
    },
  ],
};

// PENALTY_TEMP_PREDICTION
const PENALTY_TEMP_PREDICTION_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 2, dailyRoundTripMinutes: 104, dailyRoundTripError: 0, housingWan: 37.5,
      commuteWon: 105984.6666666667, totalWon: 480984.6666666666, totalWan: 48.0984666667,
      budgetRatio: 0.3206564444, timeScore: 2.5333333333, costScore: 5, homeScore: null, penalty: 0,
      overall: 3.7666666667, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 60, fareWon: 1550, limitExceeded: false},
        {destination: 2, kind: "prediction", minutes: 20, fareWon: 3529, limitExceeded: false},
      ],
    },
    {
      id: 1, dailyRoundTripMinutes: 113.6, dailyRoundTripError: 0, housingWan: 37.5,
      commuteWon: 105984.6666666667, totalWon: 480984.6666666666, totalWan: 48.0984666667,
      budgetRatio: 0.3206564444, timeScore: 2.2133333333, costScore: 5, homeScore: null, penalty: 1,
      overall: 2.6066666667, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 65, fareWon: 1550, limitExceeded: true},
        {destination: 2, kind: "prediction", minutes: 24, fareWon: 3529, limitExceeded: true},
      ],
    },
  ],
};

// TIE_EXACT
const TIE_EXACT_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 48, dailyRoundTripError: 0, housingWan: 0, commuteWon: 0,
      totalWon: 0, totalWan: 0, budgetRatio: 0, timeScore: 4.4, costScore: 5, homeScore: 0.8,
      penalty: 0, overall: 0.8, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 30, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 2, dailyRoundTripMinutes: 48, dailyRoundTripError: 0, housingWan: 0, commuteWon: 0,
      totalWon: 0, totalWan: 0, budgetRatio: 0, timeScore: 4.4, costScore: 5, homeScore: 0.5,
      penalty: 0, overall: 0.5, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 30, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 3, dailyRoundTripMinutes: 48, dailyRoundTripError: 0, housingWan: 0, commuteWon: 0,
      totalWon: 0, totalWan: 0, budgetRatio: 0, timeScore: 4.4, costScore: 5, homeScore: 0.21,
      penalty: 0, overall: 0.5, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "temp", minutes: 30, fareWon: 0, limitExceeded: false},
      ],
    },
  ],
};

// MIXED_ERROR
const MIXED_ERROR_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 2, dailyRoundTripMinutes: 45.2, dailyRoundTripError: 4, housingWan: 88.75,
      commuteWon: 55466.6666666667, totalWon: 942966.6666666666, totalWan: 94.2966666667,
      budgetRatio: 0.6286444444, timeScore: 4.4933333333, costScore: 5, homeScore: 3.5, penalty: 0,
      overall: 4.4973333333, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 22, fareWon: 1250, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 25, fareWon: 1400, limitExceeded: false},
      ],
    },
    {
      id: 1, dailyRoundTripMinutes: 66, dailyRoundTripError: 3.2, housingWan: 127.5,
      commuteWon: 58500, totalWon: 1333500, totalWan: 133.35, budgetRatio: 0.889, timeScore: 3.8,
      costScore: 4.11, homeScore: 4, penalty: 0, overall: 3.964, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 30, fareWon: 1250, limitExceeded: false},
        {destination: 2, kind: "temp", minutes: 45, fareWon: 1750, limitExceeded: false},
      ],
    },
  ],
};

// EQUAL_SCORES
const EQUAL_SCORES_EXPECTED =
{
  budgetWan: 100, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 3, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 50, commuteWon: 0,
      totalWon: 500000, totalWan: 50, budgetRatio: 0.5, timeScore: 5, costScore: 5, homeScore: null,
      penalty: 0, overall: 5, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 1, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 100, commuteWon: 0,
      totalWon: 1000000, totalWan: 100, budgetRatio: 1, timeScore: 5, costScore: 3, homeScore: null,
      penalty: 0, overall: 4, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 2, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 100, commuteWon: 0,
      totalWon: 1000000, totalWan: 100, budgetRatio: 1, timeScore: 5, costScore: 3, homeScore: null,
      penalty: 0, overall: 4, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
    {
      id: 4, dailyRoundTripMinutes: 30, dailyRoundTripError: 0, housingWan: 100, commuteWon: 0,
      totalWon: 1000000, totalWan: 100, budgetRatio: 1, timeScore: 5, costScore: 3, homeScore: null,
      penalty: 0, overall: 4, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "temp", minutes: 15, fareWon: 0, limitExceeded: false},
      ],
    },
  ],
};

// NULL_FARE
const NULL_FARE_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 50.4, dailyRoundTripError: 3.2, housingWan: 127.5,
      commuteWon: 0, totalWon: 1275000, totalWan: 127.5, budgetRatio: 0.85, timeScore: 4.32,
      costScore: 4.5, homeScore: 4, penalty: 0, overall: 4.328, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 22, fareWon: null, limitExceeded: false},
        {destination: 2, kind: "temp", minutes: 38, fareWon: null, limitExceeded: false},
      ],
    },
  ],
};
// ── 참조 구현 기대값 (위 줄까지 생성 블록) ──

// ScoreInput 조립: 시나리오의 설정 키는 이미 camelCase다.
const build = (scenario) => ({
  destinations: scenario.destinations,
  candidates: scenario.candidates,
  legs: scenario.legs,
  ...scenario.settings,
});

const EPSILON = 1e-9;
function closeTo(actual, expected, label) {
  assert.equal(typeof actual, "number", `${label}: 숫자여야 한다 (실제 ${actual})`);
  assert.ok(Math.abs(actual - expected) <= EPSILON, `${label}: ${actual} ≠ ${expected}`);
}

// ── 테스트 ──

test("시간 점수: 하루 왕복 30분까지 5.0, 30분마다 1.0 빼고 0.5에서 자른다", () => {
  for (const { dailyRoundTripMinutes, timeScore: expected } of TIME_BOUNDARIES_EXPECTED.ranked) {
    closeTo(timeScore(dailyRoundTripMinutes), expected, `하루 왕복 ${dailyRoundTripMinutes}분`);
  }
});

test("비용 점수: 예산의 80%까지 5.0, 100%에서 3.0, 120%에서 1.0, 넘으면 1.0", () => {
  for (const { budgetRatio, costScore: expected } of COST_BOUNDARIES_EXPECTED.ranked) {
    closeTo(costScore(budgetRatio), expected, `예산 대비 ${budgetRatio}`);
  }
});

// ── 시나리오 비교 도우미 ──

const NUMERIC_FIELDS = [
  "dailyRoundTripMinutes", "dailyRoundTripError", "housingWan", "commuteWon", "totalWon", "totalWan",
  "budgetRatio", "timeScore", "costScore", "penalty", "overall",
];

function assertLeg(actual, expected, candidateId) {
  const label = `후보지 ${candidateId}→목적지 ${expected.destination}`;
  assert.equal(actual.destination.id, expected.destination, `${label}: 목적지`);
  assert.equal(actual.kind, expected.kind, `${label}: 구간 값 종류`);
  closeTo(actual.minutes, expected.minutes, `${label} 분`);
  if (expected.fareWon === null) assert.equal(actual.fareWon, null, `${label} 요금`);
  else closeTo(actual.fareWon, expected.fareWon, `${label} 요금`);
  assert.equal(actual.limitExceeded, expected.limitExceeded, `${label} 한계 초과`);
}

// scoreCandidates 결과를 참조 구현 기대값과 필드별로 비교한다(기대값에 있는 키만 본다).
function assertScenario(scenario, expected) {
  const result = scoreCandidates(build(scenario));
  if (expected.budgetWan === null) assert.equal(result.budgetWan, null, "기준 예산");
  else closeTo(result.budgetWan, expected.budgetWan, "기준 예산");
  assert.equal(result.budgetIsDefault, expected.budgetIsDefault, "예산을 안 넣었는가");
  assert.deepEqual(result.ranked.map((c) => c.candidate.id), expected.ranked.map((c) => c.id), "순위 순서");
  assert.deepEqual(
    result.held.map((h) => ({ id: h.candidate.id, reason: h.reason, missing: h.missing.map((d) => d.id) })),
    expected.held,
    "순위 보류 후보지(사유·값이 없는 목적지)",
  );
  expected.ranked.forEach((exp, i) => {
    const act = result.ranked[i];
    for (const [key, value] of Object.entries(exp)) {
      // id 는 위의 순위 순서 비교에서 이미 확인했다
      if (key === "id") continue;
      if (NUMERIC_FIELDS.includes(key)) closeTo(act[key], value, `후보지 ${exp.id} ${key}`);
      else if (key === "legs") {
        assert.equal(act.legs.length, value.length, `후보지 ${exp.id} 구간 수`);
        value.forEach((leg, j) => assertLeg(act.legs[j], leg, exp.id));
      } else assert.deepEqual(act[key], value, `후보지 ${exp.id} ${key}`);
    }
  });
  return result;
}

// 참조 구현을 돌려 얻은 시나리오 하나를 "기대값과 같은가" 테스트로 등록한다.
function referenceCase(name, scenario, expected) {
  test(`${name} — 참조 구현과 같다`, () => assertScenario(scenario, expected));
}

referenceCase("기획서 5.4 예시", EXAMPLE, EXAMPLE_EXPECTED);

test("기획서 5.4 예시: 구간 표시 정보와 동률 표시", () => {
  const { ranked: [first, second, third] } = assertScenario(EXAMPLE, EXAMPLE_EXPECTED);
  // 서버가 준 통계(오차·표본 수·신뢰도·도착 시각 초과)는 점수 결과에 그대로 실린다
  const [company, hq] = third.legs;
  assert.equal(company.errorMinutes, 2);
  assert.equal(company.sampleCount, 8);
  assert.equal(company.confidence, "NORMAL");
  assert.equal(company.arrivalOver, true);
  assert.equal(hq.arrivalOver, false);
  // 2위만 바로 앞 후보(1위)와 0.3 미만 차이라 동률이다(1·3위는 0.5 차이)
  assert.deepEqual([first.tieWithPrev, second.tieWithPrev, third.tieWithPrev], [false, true, false]);
});

referenceCase("예산이 없으면 최저가 × 1.25 를 기준으로 삼는다", NO_BUDGET, NO_BUDGET_EXPECTED);
referenceCase("주거 점수가 없으면 주거 항목을 빼고 가중치를 재정규화한다", HOME_MISSING, HOME_MISSING_EXPECTED);
referenceCase("값이 없는 구간이 있는 후보지는 순위 보류다", HELD, HELD_EXPECTED);
referenceCase("자차 예측이 없는 후보지는 순위 보류다", CAR_MISSING, CAR_MISSING_EXPECTED);

test("순위 보류 후보지: 사유와 어떤 구간이 비었는지 알려 준다", () => {
  const { held } = assertScenario(HELD, HELD_EXPECTED);
  assert.equal(held[0].reason, "missing_leg");
  assert.deepEqual(held[0].missing.map((d) => d.id), [1], "값이 없는 목적지");
  assert.deepEqual(held[0].legs.map((leg) => leg.kind), ["missing", "typical"], "구간별 값 유무");
  assert.equal(
    heldReasonText(held[0]),
    '미측정 구간(회사)이 있어 순위를 내지 않았습니다. "지금 측정"을 누르면 참고값이 생깁니다',
  );
});

referenceCase("자차 예측과 주차비(방문 1회당), 대중교통 임시값", CAR_PARKING, CAR_PARKING_EXPECTED);
referenceCase("한계 초과 감점은 목적지마다 0.5, 최대 1.5(한계와 같으면 초과 아님)", PENALTY_CAP, PENALTY_CAP_EXPECTED);
referenceCase(
  "한계 초과 감점은 임시값·자차 예측 구간에도 붙는다(한계와 같으면 초과 아님)",
  PENALTY_TEMP_PREDICTION,
  PENALTY_TEMP_PREDICTION_EXPECTED,
);
referenceCase("시간 점수 경계(하루 왕복 20/30/60/90/120/150/165/200분)", TIME_BOUNDARIES, TIME_BOUNDARIES_EXPECTED);
referenceCase("비용 점수 경계(예산의 50/80/90/100/110/120/130%)", COST_BOUNDARIES, COST_BOUNDARIES_EXPECTED);
referenceCase("동률은 바로 앞 순위와 0.3 미만 차이일 때만 표시한다", TIE_CHAIN, TIE_CHAIN_EXPECTED);
referenceCase(
  "동률 경계: 종합 평점 차이가 0.3 미만이 아니면(0.3 이상) 동률로 표시하지 않는다",
  TIE_EXACT,
  TIE_EXACT_EXPECTED,
);
referenceCase("가중치를 바꾸면 그 가중치로 재점수한다", CUSTOM_WEIGHTS, CUSTOM_WEIGHTS_EXPECTED);
referenceCase("가중치가 모두 0이면 기본 가중치로 계산한다", WEIGHTS_ZERO, EXAMPLE_EXPECTED);
referenceCase("꺼진 목적지는 점수 계산에서 뺀다", DISABLED_DESTINATION, EXAMPLE_EXPECTED);
referenceCase("주거 가중치만 있으면 종합 평점은 주거 점수에서 감점을 뺀 값이다", WEIGHTS_HOME_ONLY, WEIGHTS_HOME_ONLY_EXPECTED);
referenceCase(
  "주거 가중치만 있는데 주거 점수가 없는 후보지는 순위 보류다",
  WEIGHTS_HOME_ONLY_NO_HOME,
  WEIGHTS_HOME_ONLY_NO_HOME_EXPECTED,
);
referenceCase("종합 평점은 0.5 밑으로 내려가지 않는다", OVERALL_FLOOR, OVERALL_FLOOR_EXPECTED);
referenceCase("하루 왕복 오차는 통상 시간 구간의 오차만 더한다(임시값 구간은 오차 없음)", MIXED_ERROR, MIXED_ERROR_EXPECTED);
referenceCase("점수가 같은 후보지는 입력 순서를 지킨다", EQUAL_SCORES, EQUAL_SCORES_EXPECTED);
referenceCase("요금을 재지 못한 구간은 비용 0 으로 계산한다", NULL_FARE, NULL_FARE_EXPECTED);

test("동률 경계: 0.8 − 0.5 = 0.3 은 동률이 아니고, 바닥으로 같아진 0.5 끼리는 동률이다", () => {
  const { ranked } = assertScenario(TIE_EXACT, TIE_EXACT_EXPECTED);
  assert.deepEqual(ranked.map((c) => c.candidate.id), [1, 2, 3]);
  assert.ok(ranked[0].overall - ranked[1].overall >= 0.3, "1·2위 차이는 0.3 이상");
  assert.deepEqual(ranked.map((c) => c.tieWithPrev), [false, false, true]);
});

test("주거 가중치만 쓰는데 주거 점수가 없으면 '주거 점수가 없어 점수를 낼 수 없습니다'로 순위 보류다", () => {
  const { held, ranked } = assertScenario(WEIGHTS_HOME_ONLY_NO_HOME, WEIGHTS_HOME_ONLY_NO_HOME_EXPECTED);
  // 주거 점수가 있는 후보지 1 은 점수를 낸다. 기본 가중치로 몰래 점수를 매기지 않는다.
  assert.deepEqual(ranked.map((c) => c.candidate.id), [1]);
  assert.equal(held.length, 1);
  assert.equal(held[0].reason, "no_home_score");
  assert.deepEqual(held[0].missing, [], "구간 값은 다 있다");
  assert.equal(
    heldReasonText(held[0]),
    "주거 점수가 없어 점수를 낼 수 없습니다 — 주거 평점을 입력하거나 시간·비용 가중치를 두세요",
  );
  // 보류 중에도 구간 값은 보인다
  assert.deepEqual(held[0].legs.map((leg) => leg.kind), ["temp"]);
});

test("종합 평점 바닥: 감점을 뺀 값이 0.5 미만이면 0.5 다", () => {
  const { ranked } = assertScenario(OVERALL_FLOOR, OVERALL_FLOOR_EXPECTED);
  assert.equal(ranked[0].timeScore, 0.5);
  assert.equal(ranked[0].costScore, 1);
  assert.equal(ranked[0].penalty, 1.5);
  assert.equal(ranked[0].overall, 0.5);
});

test("요금 미측정(fareWon null): 결과에는 null 이 그대로 실리고, 비용은 요금 0 일 때와 같다", () => {
  const { ranked } = assertScenario(NULL_FARE, NULL_FARE_EXPECTED);
  assert.deepEqual(ranked[0].legs.map((leg) => leg.fareWon), [null, null]);
  assert.equal(ranked[0].commuteWon, 0);
  const asZero = {
    ...NULL_FARE,
    legs: NULL_FARE.legs.map((leg) => ({ ...leg, fare_won: leg.fare_won ?? 0, temp_fare_won: leg.temp_fare_won ?? 0 })),
  };
  // 구간의 요금 표시(fareWon null ↔ 0)와 그대로 실린 통계 입력(stat)만 다르고 비용·점수는 같다
  const withoutLegFare = (result) => ({
    ...result,
    ranked: result.ranked.map((c) => ({ ...c, legs: c.legs.map(({ fareWon, stat, ...leg }) => leg) })),
  });
  assert.deepEqual(withoutLegFare(scoreCandidates(build(asZero))), withoutLegFare(scoreCandidates(build(NULL_FARE))));
});

test("점수를 낼 후보가 없으면 빈 결과를 돌려준다", () => {
  // 참조 구현은 이 경우 min()/ranked[0] 에서 실패한다. 화면은 빈 순위표를 보여 주면 된다.
  const empty = scoreCandidates({ ...build(NO_BUDGET), candidates: [] });
  assert.deepEqual(empty.ranked, []);
  assert.deepEqual(empty.held, []);
  assert.equal(empty.budgetWan, null);
  assert.equal(empty.budgetIsDefault, true);

  const allHeld = scoreCandidates({ ...build(NO_BUDGET), legs: [] });
  assert.deepEqual(allHeld.ranked, []);
  assert.deepEqual(allHeld.held.map((h) => h.candidate.id), [1, 2, 3]);
  assert.deepEqual(allHeld.held[0].missing.map((d) => d.id), [1, 2]);
  assert.equal(allHeld.budgetWan, null);
  assert.equal(allHeld.budgetIsDefault, true);
});
