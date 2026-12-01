import type { PrepaymentFeeInput, PrepaymentFeeResult } from "@/domains/calculators/lib/data/loan/types";

/**
 * Calculate prepayment fee (중도상환수수료)
 *
 * Fee = prepaymentAmount * feeRate * (remainingDays / feePeriodDays)
 * remainingDays = feePeriodDays - elapsedDays (min 0)
 */
export function calculatePrepaymentFee(input: PrepaymentFeeInput): PrepaymentFeeResult {
  const feePeriodDays = input.feePeriodYears * 365;
  const remainingDays = Math.max(0, feePeriodDays - input.elapsedDays);
  const exemptionRate = feePeriodDays > 0
    ? Math.round((input.elapsedDays / feePeriodDays) * 10000) / 10000
    : 1;

  const grossFee = Math.round(input.prepaymentAmount * (input.feeRate / 100));
  const netFee = remainingDays <= 0
    ? 0
    : Math.round(input.prepaymentAmount * (input.feeRate / 100) * (remainingDays / feePeriodDays));

  return {
    grossFee,
    exemptionRate: Math.min(1, exemptionRate),
    netFee,
    remainingDays,
  };
}
