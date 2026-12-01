import { SAMJJEOMSAMM_FEE_RATES } from "@/domains/calculators/lib/data/tax/deductions";

// Tax service cost reference data
// Sources:
//   환급 대행: 공정위 제재 발표, 삼쩜삼 공식 | 조사일: 2026-05-30
//   SSEM: https://www.ssem.kr/rate.html | 조사일: 2026-03-28
//   세무사: 업계 평균 | 조사일: 2026-03-28
// Update: 연 1회 수동 갱신 (5월 세금 시즌 전)

function getFeeRate(refundAmount: number) {
  if (refundAmount < SAMJJEOMSAMM_FEE_RATES.small.threshold) {
    return SAMJJEOMSAMM_FEE_RATES.small;
  }
  if (refundAmount < SAMJJEOMSAMM_FEE_RATES.medium.threshold) {
    return SAMJJEOMSAMM_FEE_RATES.medium;
  }
  return SAMJJEOMSAMM_FEE_RATES.large;
}

export const TAX_SERVICES = {
  samjjeomsamm: {
    name: "환급 대행",
    type: "tiered" as const,
    description: "환급액 구간별 차등 (소액 7~10%, 중간 10~20%, 대액 2~3.3%)",
  },
  ssem: {
    name: "SSEM",
    type: "flat" as const,
    flatFee: 33_000,
    description: "건당 33,000원 (정액)",
  },
  taxAccountant: {
    name: "세무사",
    type: "range" as const,
    rangeMin: 300_000,
    rangeMax: 500_000,
    description: "30~50만원 (연 1회)",
  },
} as const;

export interface ServiceCostResult {
  samjjeomsamm: { min: number; max: number; typical: number };
  ssem: number;
  taxAccountant: { min: number; max: number };
  selfService: number;
}

export function calculateServiceCosts(refundAmount: number): ServiceCostResult {
  const rate = getFeeRate(refundAmount);
  return {
    samjjeomsamm: {
      min: Math.round(Math.max(refundAmount, 0) * rate.min),
      max: Math.round(Math.max(refundAmount, 0) * rate.max),
      typical: Math.round(Math.max(refundAmount, 0) * rate.typical),
    },
    ssem: TAX_SERVICES.ssem.flatFee,
    taxAccountant: {
      min: TAX_SERVICES.taxAccountant.rangeMin,
      max: TAX_SERVICES.taxAccountant.rangeMax,
    },
    selfService: 0,
  };
}
