import type { ParentalLeaveRates } from "@/domains/calculators/lib/data/baby/types";

// 2026년 육아휴직 급여 기준
// 출처: 고용노동부 https://www.moel.go.kr | 조사일: 2026-03-16
export const PARENTAL_LEAVE_RATES: ParentalLeaveRates = {
  lastUpdated: "2026-03-16",
  year: 2026,
  standard: {
    periods: [
      { fromMonth: 1, toMonth: 3, rate: 1.0, upperLimit: 250, lowerLimit: 70 },
      { fromMonth: 4, toMonth: 6, rate: 1.0, upperLimit: 200, lowerLimit: 70 },
      { fromMonth: 7, toMonth: 12, rate: 0.8, upperLimit: 160, lowerLimit: 70 },
    ],
  },
  sixPlusSix: {
    maxChildAgeMonths: 18, // 자녀 18개월 이내
    periods: [
      { month: 1, upperLimit: 250 },
      { month: 2, upperLimit: 250 },
      { month: 3, upperLimit: 300 },
      { month: 4, upperLimit: 350 },
      { month: 5, upperLimit: 400 },
      { month: 6, upperLimit: 450 },
    ],
  },
};
