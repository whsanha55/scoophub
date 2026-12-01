import { RATES } from "@/domains/calculators/lib/data/rent/rates";

export interface JeonseCostInput {
  jeonseDeposit: number; // 만원
  ownCapital: number;
  loanRate: number; // %
  hasGuaranteeInsurance: boolean;
  guaranteeInsuranceRate: number; // %
  contractPeriodYears: 1 | 2;
  opportunityCostRate: number; // %
}

export interface JeonseCostResult {
  loanAmount: number;
  monthlyLoanInterest: number;
  totalLoanInterest: number;
  insuranceFee: number;
  opportunityCost: number;
  totalCost: number;
  monthlyAvg: number;
}

export function calculateJeonseCost(input: JeonseCostInput): JeonseCostResult {
  const months = input.contractPeriodYears * 12;
  const loanAmount = Math.max(0, input.jeonseDeposit - input.ownCapital);
  const monthlyLoanInterest = (loanAmount * (input.loanRate / 100)) / 12;
  const totalLoanInterest = monthlyLoanInterest * months;

  const insuranceFee = input.hasGuaranteeInsurance
    ? input.jeonseDeposit *
      (input.guaranteeInsuranceRate / 100) *
      input.contractPeriodYears
    : 0;

  const opportunityCost =
    input.ownCapital *
    (input.opportunityCostRate / 100) *
    input.contractPeriodYears;

  const totalCost = totalLoanInterest + insuranceFee + opportunityCost;
  const monthlyAvg = totalCost / months;

  return {
    loanAmount,
    monthlyLoanInterest,
    totalLoanInterest,
    insuranceFee,
    opportunityCost,
    totalCost,
    monthlyAvg,
  };
}

export interface WolseCostInput {
  wolseDeposit: number; // 만원
  monthlyRent: number;
  hasDepositLoan: boolean;
  depositLoanRate: number; // %
  annualIncome: number; // 만원
  applyTaxDeduction: "auto" | "yes" | "no";
  contractPeriodYears: 1 | 2;
  opportunityCostRate: number; // %
}

export interface WolseCostResult {
  totalRent: number;
  depositLoanInterest: number;
  opportunityCost: number;
  taxRefund: number;
  totalCost: number;
  monthlyAvg: number;
}

export function calculateWolseCost(input: WolseCostInput): WolseCostResult {
  const months = input.contractPeriodYears * 12;
  const totalRent = input.monthlyRent * months;

  const depositLoanInterest = input.hasDepositLoan
    ? ((input.wolseDeposit * (input.depositLoanRate / 100)) / 12) * months
    : 0;

  const ownPortion = input.hasDepositLoan ? 0 : input.wolseDeposit;
  const opportunityCost =
    ownPortion * (input.opportunityCostRate / 100) * input.contractPeriodYears;

  let taxRefund = 0;
  const shouldApply =
    input.applyTaxDeduction === "yes" ||
    (input.applyTaxDeduction === "auto" &&
      input.annualIncome > 0 &&
      input.annualIncome <= RATES.taxDeduction.maxIncome);

  if (shouldApply) {
    const annualRent = input.monthlyRent * 12;
    const annualDeductionBase = Math.min(
      annualRent,
      RATES.taxDeduction.maxDeductionBase
    );
    const deductionRate =
      input.annualIncome <= RATES.taxDeduction.incomeThreshold
        ? RATES.taxDeduction.highRate
        : RATES.taxDeduction.lowRate;
    taxRefund =
      annualDeductionBase * deductionRate * input.contractPeriodYears;
  }

  const totalCost =
    totalRent + depositLoanInterest + opportunityCost - taxRefund;
  const monthlyAvg = totalCost / months;

  return {
    totalRent,
    depositLoanInterest,
    opportunityCost,
    taxRefund,
    totalCost,
    monthlyAvg,
  };
}

export interface ComparisonInput {
  contractPeriodYears: 1 | 2;
  annualIncome: number;
  jeonseDeposit: number;
  jeonseOwnCapital: number;
  jeonseLoanRate: number;
  hasGuaranteeInsurance: boolean;
  guaranteeInsuranceRate: number;
  wolseDeposit: number;
  monthlyRent: number;
  hasWolseDepositLoan: boolean;
  wolseLoanRate: number;
  applyTaxDeduction: "auto" | "yes" | "no";
}

export interface ComparisonResult {
  jeonse: JeonseCostResult;
  wolse: WolseCostResult;
  diff: number; // wolse - jeonse (negative = wolse cheaper)
  monthlyDiff: number; // absolute monthly difference
  advantage: "jeonse" | "wolse" | "equal";
}

export function compareJeonseVsWolse(
  input: ComparisonInput
): ComparisonResult {
  const jeonse = calculateJeonseCost({
    jeonseDeposit: input.jeonseDeposit,
    ownCapital: input.jeonseOwnCapital,
    loanRate: input.jeonseLoanRate,
    hasGuaranteeInsurance: input.hasGuaranteeInsurance,
    guaranteeInsuranceRate: input.guaranteeInsuranceRate,
    contractPeriodYears: input.contractPeriodYears,
    opportunityCostRate: RATES.opportunityCostRate,
  });

  const wolse = calculateWolseCost({
    wolseDeposit: input.wolseDeposit,
    monthlyRent: input.monthlyRent,
    hasDepositLoan: input.hasWolseDepositLoan,
    depositLoanRate: input.wolseLoanRate,
    annualIncome: input.annualIncome,
    applyTaxDeduction: input.applyTaxDeduction,
    contractPeriodYears: input.contractPeriodYears,
    opportunityCostRate: RATES.opportunityCostRate,
  });

  const diff = wolse.totalCost - jeonse.totalCost;
  const months = input.contractPeriodYears * 12;
  const monthlyDiff = Math.abs(diff) / months;

  let advantage: "jeonse" | "wolse" | "equal";
  if (Math.abs(diff) < 1) {
    advantage = "equal";
  } else if (diff > 0) {
    advantage = "jeonse";
  } else {
    advantage = "wolse";
  }

  return { jeonse, wolse, diff, monthlyDiff, advantage };
}

export interface SimulationPoint {
  wolseDeposit: number;
  monthlyRent: number;
  wolseTotalCost: number;
  jeonseTotalCost: number;
  diff: number;
}

export function calculateBreakEvenRent(
  jeonseTotalCost: number,
  wolseDeposit: number,
  annualIncome: number,
  contractPeriodYears: 1 | 2
): number {
  const months = contractPeriodYears * 12;
  const depositOpportunityCost =
    wolseDeposit * (RATES.opportunityCostRate / 100) * contractPeriodYears;
  const costToMatch = jeonseTotalCost - depositOpportunityCost;

  const shouldDeduct =
    annualIncome > 0 && annualIncome <= RATES.taxDeduction.maxIncome;

  if (!shouldDeduct) {
    return costToMatch / months;
  }

  const deductionRate =
    annualIncome <= RATES.taxDeduction.incomeThreshold
      ? RATES.taxDeduction.highRate
      : RATES.taxDeduction.lowRate;

  // For rents where annual rent <= 1000만 (deduction cap):
  // costToMatch = rent * months * (1 - deductionRate * years / months * 12 / 12)
  // Simplify: costToMatch = rent * months - rent * 12 * deductionRate * years
  // = rent * (months - 12 * deductionRate * years)
  const effectiveMonths = months - 12 * deductionRate * contractPeriodYears;
  const breakEvenRent = costToMatch / effectiveMonths;

  // Verify it's within deduction cap
  if (breakEvenRent * 12 <= RATES.taxDeduction.maxDeductionBase) {
    return breakEvenRent;
  }

  // If exceeds cap, recalculate with fixed deduction
  const fixedRefund =
    RATES.taxDeduction.maxDeductionBase *
    deductionRate *
    contractPeriodYears;
  return (costToMatch + fixedRefund) / months;
}

export function generateSimulationData(
  input: ComparisonInput,
  steps: number = 20
): SimulationPoint[] {
  const { jeonseDeposit } = input;
  const maxDeposit = jeonseDeposit;
  const step = maxDeposit / steps;
  const points: SimulationPoint[] = [];

  const jeonseResult = calculateJeonseCost({
    jeonseDeposit: input.jeonseDeposit,
    ownCapital: input.jeonseOwnCapital,
    loanRate: input.jeonseLoanRate,
    hasGuaranteeInsurance: input.hasGuaranteeInsurance,
    guaranteeInsuranceRate: input.guaranteeInsuranceRate,
    contractPeriodYears: input.contractPeriodYears,
    opportunityCostRate: RATES.opportunityCostRate,
  });

  for (let i = 0; i <= steps; i++) {
    const deposit = Math.round(step * i);
    // Convert deposit difference to rent using legal conversion rate
    const depositDiff = jeonseDeposit - deposit;
    const monthlyRent =
      (depositDiff * (RATES.legalConversionRate / 100)) / 12;

    if (monthlyRent < 0) continue;

    const wolseResult = calculateWolseCost({
      wolseDeposit: deposit,
      monthlyRent,
      hasDepositLoan: false,
      depositLoanRate: input.wolseLoanRate,
      annualIncome: input.annualIncome,
      applyTaxDeduction: input.applyTaxDeduction,
      contractPeriodYears: input.contractPeriodYears,
      opportunityCostRate: RATES.opportunityCostRate,
    });

    points.push({
      wolseDeposit: deposit,
      monthlyRent: Math.round(monthlyRent * 10) / 10,
      wolseTotalCost: wolseResult.totalCost,
      jeonseTotalCost: jeonseResult.totalCost,
      diff: wolseResult.totalCost - jeonseResult.totalCost,
    });
  }

  return points;
}
