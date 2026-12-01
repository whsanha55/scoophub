import { INSURANCE_RATES_2026 } from "@/domains/calculators/lib/data/tax/insurance-rates";
import { DEDUCTIONS } from "@/domains/calculators/lib/data/tax/deductions";

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Estimate prepaid tax (3.3% withholding)
 */
export function estimatePrepaidTax(totalRevenue: number): number {
  return Math.round(totalRevenue * DEDUCTIONS.withholdingRate);
}

/**
 * Estimate annual national pension for freelancer (regional subscriber)
 */
export function estimateNationalPension(income: number): number {
  if (income <= 0) return 0;
  const ins = INSURANCE_RATES_2026.nationalPension;
  const monthlyStandard = clamp(Math.round(income / 12), ins.lowerLimit, ins.upperLimit);
  const monthlyPension = Math.round(monthlyStandard * ins.total);
  return monthlyPension * 12;
}

/**
 * Estimate annual health insurance for freelancer (regional subscriber, simplified)
 */
export function estimateHealthInsurance(income: number): number {
  if (income <= 0) return 0;
  return Math.round(income * INSURANCE_RATES_2026.healthInsurance.total);
}

/**
 * Determine expense rate type based on revenue vs threshold
 */
export function determineExpenseRateType(
  revenue: number,
  threshold: number
): "simple" | "standard" {
  return revenue < threshold ? "simple" : "standard";
}
