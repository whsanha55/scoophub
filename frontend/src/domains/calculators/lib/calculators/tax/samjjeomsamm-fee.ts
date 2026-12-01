import { SAMJJEOMSAMM_FEE_RATES } from "@/domains/calculators/lib/data/tax/deductions";

export interface SamjjeomssammComparison {
  estimatedFee: number;
  feeRangeMin: number;
  feeRangeMax: number;
  savings: number;
}

function getFeeRate(refundAmount: number) {
  if (refundAmount < SAMJJEOMSAMM_FEE_RATES.small.threshold) {
    return SAMJJEOMSAMM_FEE_RATES.small;
  }
  if (refundAmount < SAMJJEOMSAMM_FEE_RATES.medium.threshold) {
    return SAMJJEOMSAMM_FEE_RATES.medium;
  }
  return SAMJJEOMSAMM_FEE_RATES.large;
}

export function calculateSamjjeomssammFee(refundAmount: number): SamjjeomssammComparison {
  if (refundAmount <= 0) {
    return { estimatedFee: 0, feeRangeMin: 0, feeRangeMax: 0, savings: 0 };
  }

  const rate = getFeeRate(refundAmount);
  const estimatedFee = Math.round(refundAmount * rate.typical);

  return {
    estimatedFee,
    feeRangeMin: Math.round(refundAmount * rate.min),
    feeRangeMax: Math.round(refundAmount * rate.max),
    savings: refundAmount - estimatedFee,
  };
}
