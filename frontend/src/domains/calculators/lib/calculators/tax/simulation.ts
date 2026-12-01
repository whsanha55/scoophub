import { calculateFreelancerTax } from "./freelancer-tax";
import { estimatePrepaidTax, estimateNationalPension, determineExpenseRateType } from "./auto-estimate";
import { TAX_BRACKETS_2025 } from "@/domains/calculators/lib/data/tax/tax-brackets";

export interface SimulationInput {
  industryCode: string;
  simpleRate: number;
  standardRate: number;
  threshold: number;
  dependents: number;
  revenueMin: number; // 만원
  revenueMax: number; // 만원
  step: number; // 만원
}

export interface SimulationPoint {
  revenue: number; // 만원
  totalTax: number; // 원
  refundOrPayment: number; // 원
  effectiveRate: number; // %
  taxableIncome: number; // 원
  bracketRate: number; // %
  isRefund: boolean;
}

export function simulateTaxByRevenue(input: SimulationInput): SimulationPoint[] {
  const points: SimulationPoint[] = [];

  for (let rev = input.revenueMin; rev <= input.revenueMax; rev += input.step) {
    const totalRevenue = rev * 10_000;
    const expenseRateType = determineExpenseRateType(totalRevenue, input.threshold);
    const rate = expenseRateType === "simple" ? input.simpleRate : input.standardRate;
    const income = totalRevenue - totalRevenue * (rate / 100);
    const prepaidTax = estimatePrepaidTax(totalRevenue);
    const nationalPension = estimateNationalPension(income);

    const result = calculateFreelancerTax({
      totalRevenue,
      expenseRateType,
      simpleRate: input.simpleRate,
      standardRate: input.standardRate,
      dependents: input.dependents,
      prepaidTax,
      nationalPension,
      healthInsurance: 0,
      otherDeductions: 0,
    });

    const effectiveRate =
      totalRevenue > 0 ? (result.totalTax / totalRevenue) * 100 : 0;

    points.push({
      revenue: rev,
      totalTax: result.totalTax,
      refundOrPayment: result.refundOrPayment,
      effectiveRate: Math.round(effectiveRate * 100) / 100,
      taxableIncome: result.taxableIncome,
      bracketRate: getBracketRate(result.taxableIncome),
      isRefund: result.isRefund,
    });
  }

  return points;
}

function getBracketRate(taxableIncome: number): number {
  if (taxableIncome <= 0) return 0;
  const bracket = TAX_BRACKETS_2025.find(
    (b) => taxableIncome > b.min && taxableIncome <= b.max
  ) ?? TAX_BRACKETS_2025[TAX_BRACKETS_2025.length - 1];
  return bracket.rate * 100;
}
