// 4대보험 요율 (2026년)
// 출처: https://brunch.co.kr/@shopl/486
// 조사일: 2026-03-17

export const INSURANCE_RATES_2026 = {
  nationalPension: {
    total: 0.095,
    employee: 0.0475,
    employer: 0.0475,
    upperLimit: 6_370_000,
    lowerLimit: 400_000,
  },
  healthInsurance: {
    total: 0.0719,
    employee: 0.03595,
    employer: 0.03595,
  },
  longTermCare: {
    rateOfHealth: 0.1314,
  },
  employmentInsurance: {
    total: 0.018,
    employee: 0.009,
    employer: 0.009,
  },
} as const;
