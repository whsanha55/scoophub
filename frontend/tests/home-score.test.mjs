import assert from "node:assert/strict";
import { test } from "node:test";
import { costScore, scoreCandidates, timeScore } from "../src/domains/home/lib/score.ts";

// 사는곳 비교 점수(기획서 5.2~5.3) 검증. 기대값은 손계산하지 않고 참조 구현
// ~/workspace/plans/scoophub-home-compare-score-model.py 를 돌려 얻었다.
// 시나리오 입력은 API 모양(목적지·후보지·구간 통계)이고, 빈 필드는 아래 기본값이 채운다.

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

// ── 참조 구현 기대값 (다음 줄부터 생성 블록) ──
// example
const EXAMPLE_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, minTotalWan: 90.5833333333, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 50.4, dailyRoundTripError: 4, housingWan: 127.5, commuteWon: 58500,
      totalWon: 1333500, totalWan: 133.35, budgetRatio: 0.889, timeScore: 4.32, costScore: 4.11, homeScore: 4,
      penalty: 0, overall: 4.172, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 22, fareWon: 1250, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 38, fareWon: 1750, limitExceeded: false},
      ],
    },
    {
      id: 2, dailyRoundTripMinutes: 73.2, dailyRoundTripError: 4, housingWan: 88.75, commuteWon: 72800,
      totalWon: 960300, totalWan: 96.03, budgetRatio: 0.6402, timeScore: 3.56, costScore: 5, homeScore: 3.5,
      penalty: 0, overall: 4.124, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "typical", minutes: 41.5, fareWon: 1750, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 17, fareWon: 1400, limitExceeded: false},
      ],
    },
    {
      id: 3, dailyRoundTripMinutes: 120.4, dailyRoundTripError: 4, housingWan: 83,
      commuteWon: 75833.3333333333, totalWon: 905833.3333333334, totalWan: 90.5833333333,
      budgetRatio: 0.6038888889, timeScore: 1.9866666667, costScore: 5, homeScore: 4.5, penalty: 0.5,
      overall: 3.1946666667, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 63.5, fareWon: 1750, limitExceeded: true},
        {destination: 2, kind: "typical", minutes: 47, fareWon: 1750, limitExceeded: false},
      ],
    },
  ],
};

// no_budget
const NO_BUDGET_EXPECTED =
{
  budgetWan: 113.2291666667, budgetIsDefault: true, minTotalWan: 90.5833333333, held: [],
  ranked: [
    {
      id: 2, dailyRoundTripMinutes: 73.2, dailyRoundTripError: 4, housingWan: 88.75, commuteWon: 72800,
      totalWon: 960300, totalWan: 96.03, budgetRatio: 0.8481030359, timeScore: 3.56, costScore: 4.5189696412,
      homeScore: 3.5, penalty: 0, overall: 3.9315878565, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 41.5, fareWon: 1750, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 17, fareWon: 1400, limitExceeded: false},
      ],
    },
    {
      id: 3, dailyRoundTripMinutes: 120.4, dailyRoundTripError: 4, housingWan: 83,
      commuteWon: 75833.3333333333, totalWon: 905833.3333333334, totalWan: 90.5833333333, budgetRatio: 0.8,
      timeScore: 1.9866666667, costScore: 5, homeScore: 4.5, penalty: 0.5, overall: 3.1946666667,
      tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 63.5, fareWon: 1750, limitExceeded: true},
        {destination: 2, kind: "typical", minutes: 47, fareWon: 1750, limitExceeded: false},
      ],
    },
    {
      id: 1, dailyRoundTripMinutes: 50.4, dailyRoundTripError: 4, housingWan: 127.5, commuteWon: 58500,
      totalWon: 1333500, totalWan: 133.35, budgetRatio: 1.177700092, timeScore: 4.32, costScore: 1.22299908,
      homeScore: 4, penalty: 0, overall: 3.017199632, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "typical", minutes: 22, fareWon: 1250, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 38, fareWon: 1750, limitExceeded: false},
      ],
    },
  ],
};

// home_missing
const HOME_MISSING_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, minTotalWan: 90.5833333333, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 50.4, dailyRoundTripError: 4, housingWan: 127.5, commuteWon: 58500,
      totalWon: 1333500, totalWan: 133.35, budgetRatio: 0.889, timeScore: 4.32, costScore: 4.11,
      homeScore: null, penalty: 0, overall: 4.215, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 22, fareWon: 1250, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 38, fareWon: 1750, limitExceeded: false},
      ],
    },
    {
      id: 2, dailyRoundTripMinutes: 73.2, dailyRoundTripError: 4, housingWan: 88.75, commuteWon: 72800,
      totalWon: 960300, totalWan: 96.03, budgetRatio: 0.6402, timeScore: 3.56, costScore: 5, homeScore: 3.5,
      penalty: 0, overall: 4.124, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "typical", minutes: 41.5, fareWon: 1750, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 17, fareWon: 1400, limitExceeded: false},
      ],
    },
    {
      id: 3, dailyRoundTripMinutes: 120.4, dailyRoundTripError: 4, housingWan: 83,
      commuteWon: 75833.3333333333, totalWon: 905833.3333333334, totalWan: 90.5833333333,
      budgetRatio: 0.6038888889, timeScore: 1.9866666667, costScore: 5, homeScore: 4.5, penalty: 0.5,
      overall: 3.1946666667, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 63.5, fareWon: 1750, limitExceeded: true},
        {destination: 2, kind: "typical", minutes: 47, fareWon: 1750, limitExceeded: false},
      ],
    },
  ],
};

// held
const HELD_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, minTotalWan: 90.5833333333, held: [4],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 50.4, dailyRoundTripError: 4, housingWan: 127.5, commuteWon: 58500,
      totalWon: 1333500, totalWan: 133.35, budgetRatio: 0.889, timeScore: 4.32, costScore: 4.11, homeScore: 4,
      penalty: 0, overall: 4.172, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 22, fareWon: 1250, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 38, fareWon: 1750, limitExceeded: false},
      ],
    },
    {
      id: 2, dailyRoundTripMinutes: 73.2, dailyRoundTripError: 4, housingWan: 88.75, commuteWon: 72800,
      totalWon: 960300, totalWan: 96.03, budgetRatio: 0.6402, timeScore: 3.56, costScore: 5, homeScore: 3.5,
      penalty: 0, overall: 4.124, tieWithPrev: true,
      legs: [
        {destination: 1, kind: "typical", minutes: 41.5, fareWon: 1750, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 17, fareWon: 1400, limitExceeded: false},
      ],
    },
    {
      id: 3, dailyRoundTripMinutes: 120.4, dailyRoundTripError: 4, housingWan: 83,
      commuteWon: 75833.3333333333, totalWon: 905833.3333333334, totalWan: 90.5833333333,
      budgetRatio: 0.6038888889, timeScore: 1.9866666667, costScore: 5, homeScore: 4.5, penalty: 0.5,
      overall: 3.1946666667, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 63.5, fareWon: 1750, limitExceeded: true},
        {destination: 2, kind: "typical", minutes: 47, fareWon: 1750, limitExceeded: false},
      ],
    },
  ],
};

// car_parking
const CAR_PARKING_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, minTotalWan: 59.7438666667, held: [],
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

// car_missing
const CAR_MISSING_EXPECTED =
{
  budgetWan: 121.9791666667, budgetIsDefault: true, minTotalWan: 97.5833333333, held: [1],
  ranked: [
    {
      id: 2, dailyRoundTripMinutes: 62, dailyRoundTripError: 0, housingWan: 73.75,
      commuteWon: 238333.3333333333, totalWon: 975833.3333333333, totalWan: 97.5833333333, budgetRatio: 0.8,
      timeScore: 3.9333333333, costScore: 5, homeScore: null, penalty: 0, overall: 4.4666666667,
      tieWithPrev: false,
      legs: [
        {destination: 1, kind: "prediction", minutes: 31, fareWon: 3000, limitExceeded: false},
      ],
    },
  ],
};

// penalty_cap
const PENALTY_CAP_EXPECTED =
{
  budgetWan: 100, budgetIsDefault: false, minTotalWan: 0, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 44, dailyRoundTripError: 4, housingWan: 0, commuteWon: 0, totalWon: 0,
      totalWan: 0, budgetRatio: 0, timeScore: 4.5333333333, costScore: 5, homeScore: null, penalty: 1.5,
      overall: 3.2666666667, tieWithPrev: false,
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

// time_boundaries
const TIME_BOUNDARIES_EXPECTED =
{
  budgetWan: 100, budgetIsDefault: false, minTotalWan: 0, held: [],
  ranked: [
    {id: 1, dailyRoundTripMinutes: 20, timeScore: 5},
    {id: 2, dailyRoundTripMinutes: 30, timeScore: 5},
    {id: 3, dailyRoundTripMinutes: 60, timeScore: 4},
    {id: 4, dailyRoundTripMinutes: 90, timeScore: 3},
    {id: 5, dailyRoundTripMinutes: 120, timeScore: 2},
    {id: 6, dailyRoundTripMinutes: 150, timeScore: 1},
    {id: 7, dailyRoundTripMinutes: 165, timeScore: 0.5},
    {id: 8, dailyRoundTripMinutes: 200, timeScore: 0.5},
  ],
};

// cost_boundaries
const COST_BOUNDARIES_EXPECTED =
{
  budgetWan: 100, budgetIsDefault: false, minTotalWan: 50, held: [],
  ranked: [
    {id: 1, budgetRatio: 0.5, costScore: 5},
    {id: 2, budgetRatio: 0.8, costScore: 5},
    {id: 3, budgetRatio: 0.9, costScore: 4},
    {id: 4, budgetRatio: 1, costScore: 3},
    {id: 5, budgetRatio: 1.1, costScore: 2},
    {id: 6, budgetRatio: 1.2, costScore: 1},
    {id: 7, budgetRatio: 1.3, costScore: 1},
  ],
};

// tie_chain
const TIE_CHAIN_EXPECTED =
{
  budgetWan: 100, budgetIsDefault: false, minTotalWan: 101, held: [],
  ranked: [
    {id: 1, overall: 3.95, tieWithPrev: false},
    {id: 2, overall: 3.7, tieWithPrev: true},
    {id: 3, overall: 3.45, tieWithPrev: true},
  ],
};

// custom_weights
const CUSTOM_WEIGHTS_EXPECTED =
{
  budgetWan: 150, budgetIsDefault: false, minTotalWan: 90.5833333333, held: [],
  ranked: [
    {
      id: 1, dailyRoundTripMinutes: 50.4, dailyRoundTripError: 4, housingWan: 127.5, commuteWon: 58500,
      totalWon: 1333500, totalWan: 133.35, budgetRatio: 0.889, timeScore: 4.32, costScore: 4.11, homeScore: 4,
      penalty: 0, overall: 4.214, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 22, fareWon: 1250, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 38, fareWon: 1750, limitExceeded: false},
      ],
    },
    {
      id: 2, dailyRoundTripMinutes: 73.2, dailyRoundTripError: 4, housingWan: 88.75, commuteWon: 72800,
      totalWon: 960300, totalWan: 96.03, budgetRatio: 0.6402, timeScore: 3.56, costScore: 5, homeScore: 3.5,
      penalty: 0, overall: 3.836, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 41.5, fareWon: 1750, limitExceeded: false},
        {destination: 2, kind: "typical", minutes: 17, fareWon: 1400, limitExceeded: false},
      ],
    },
    {
      id: 3, dailyRoundTripMinutes: 120.4, dailyRoundTripError: 4, housingWan: 83,
      commuteWon: 75833.3333333333, totalWon: 905833.3333333334, totalWan: 90.5833333333,
      budgetRatio: 0.6038888889, timeScore: 1.9866666667, costScore: 5, homeScore: 4.5, penalty: 0.5,
      overall: 2.592, tieWithPrev: false,
      legs: [
        {destination: 1, kind: "typical", minutes: 63.5, fareWon: 1750, limitExceeded: true},
        {destination: 2, kind: "typical", minutes: 47, fareWon: 1750, limitExceeded: false},
      ],
    },
  ],
};

// weights_zero
// 기대값은 EXAMPLE_EXPECTED와 같다.

// disabled_destination
// 기대값은 EXAMPLE_EXPECTED와 같다.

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
  if (expected.minTotalWan === null) assert.equal(result.minTotalWan, null, "최저 월 총비용");
  else closeTo(result.minTotalWan, expected.minTotalWan, "최저 월 총비용");
  assert.deepEqual(result.ranked.map((c) => c.candidate.id), expected.ranked.map((c) => c.id), "순위 순서");
  assert.deepEqual(result.held.map((h) => h.candidate.id), expected.held, "순위 보류 후보지");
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

test("기획서 5.4 예시: 구간 표시 정보와 동률 묶음", () => {
  const { ranked: [first, second, third] } = assertScenario(EXAMPLE, EXAMPLE_EXPECTED);
  // 서버가 준 통계(오차·표본 수·신뢰도·도착 시각 초과)는 점수 결과에 그대로 실린다
  const [company, hq] = third.legs;
  assert.equal(company.errorMinutes, 2);
  assert.equal(company.sampleCount, 8);
  assert.equal(company.confidence, "NORMAL");
  assert.equal(company.arrivalOver, true);
  assert.equal(hq.arrivalOver, false);
  // 1·2위만 한 묶음이다(2위가 바로 앞 후보와 0.3 미만 차이)
  assert.deepEqual([first.tieGroup, second.tieGroup, third.tieGroup], [0, 0, 1]);
});

referenceCase("예산이 없으면 최저가 × 1.25 를 기준으로 삼는다", NO_BUDGET, NO_BUDGET_EXPECTED);
referenceCase("주거 점수가 없으면 주거 항목을 빼고 가중치를 재정규화한다", HOME_MISSING, HOME_MISSING_EXPECTED);
referenceCase("값이 없는 구간이 있는 후보지는 순위 보류다", HELD, HELD_EXPECTED);
referenceCase("자차 예측이 없는 후보지는 순위 보류다", CAR_MISSING, CAR_MISSING_EXPECTED);

test("순위 보류 후보지: 어떤 구간이 비었는지 알려 준다", () => {
  const { held } = assertScenario(HELD, HELD_EXPECTED);
  assert.deepEqual(held[0].missing.map((d) => d.id), [1], "값이 없는 목적지");
  assert.deepEqual(held[0].legs.map((leg) => leg.kind), ["missing", "typical"], "구간별 값 유무");
});

referenceCase("자차 예측과 주차비(방문 1회당), 대중교통 임시값", CAR_PARKING, CAR_PARKING_EXPECTED);
referenceCase("한계 초과 감점은 목적지마다 0.5, 최대 1.5(한계와 같으면 초과 아님)", PENALTY_CAP, PENALTY_CAP_EXPECTED);
referenceCase("시간 점수 경계(하루 왕복 20/30/60/90/120/150/165/200분)", TIME_BOUNDARIES, TIME_BOUNDARIES_EXPECTED);
referenceCase("비용 점수 경계(예산의 50/80/90/100/110/120/130%)", COST_BOUNDARIES, COST_BOUNDARIES_EXPECTED);
referenceCase("동률은 바로 앞 순위와 0.3 미만 차이일 때만 표시한다", TIE_CHAIN, TIE_CHAIN_EXPECTED);
referenceCase("가중치를 바꾸면 그 가중치로 재점수한다", CUSTOM_WEIGHTS, CUSTOM_WEIGHTS_EXPECTED);
referenceCase("가중치가 모두 0이면 기본 가중치로 계산한다", WEIGHTS_ZERO, EXAMPLE_EXPECTED);
referenceCase("꺼진 목적지는 점수 계산에서 뺀다", DISABLED_DESTINATION, EXAMPLE_EXPECTED);

test("점수를 낼 후보가 없으면 빈 결과를 돌려준다", () => {
  // 참조 구현은 이 경우 min()/ranked[0] 에서 실패한다. 화면은 빈 순위표를 보여 주면 된다.
  const empty = scoreCandidates({ ...build(NO_BUDGET), candidates: [] });
  assert.deepEqual(empty.ranked, []);
  assert.deepEqual(empty.held, []);
  assert.equal(empty.budgetWan, null);
  assert.equal(empty.minTotalWan, null);

  const allHeld = scoreCandidates({ ...build(NO_BUDGET), legs: [] });
  assert.deepEqual(allHeld.ranked, []);
  assert.deepEqual(allHeld.held.map((h) => h.candidate.id), [1, 2, 3]);
  assert.deepEqual(allHeld.held[0].missing.map((d) => d.id), [1, 2]);
  assert.equal(allHeld.budgetWan, null);
  assert.equal(allHeld.budgetIsDefault, true);
});
