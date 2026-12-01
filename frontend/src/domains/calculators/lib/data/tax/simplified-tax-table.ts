// 간이세액표 (2025년 기준, 월급여 기준 소득세)
// 출처: https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=6590&cntntsId=7805
// 조사일: 2026-03-17
// 비고: 실제 간이세액표는 수백 행이므로, 주요 구간을 보간하여 추정.
//       정확한 값은 국세청 간이세액표 CSV 참조.

import { TAX_BRACKETS_2025 } from "./tax-brackets";
import { calculateEarnedIncomeDeduction } from "./earned-income-deduction";

/**
 * Estimate monthly income tax based on simplified tax table logic.
 * Uses annualized calculation method:
 * monthly salary * 12 → earned income deduction → personal exemption → tax brackets → / 12
 */
export function estimateMonthlyIncomeTax(
  monthlySalary: number,
  dependents: number = 1
): number {
  if (monthlySalary <= 0) return 0;

  const annualSalary = monthlySalary * 12;
  const earnedIncomeDeduction = calculateEarnedIncomeDeduction(annualSalary);
  const earnedIncome = annualSalary - earnedIncomeDeduction;

  const personalExemption = dependents * 1_500_000;
  const standardDeduction = 0; // simplified
  const taxableIncome = Math.max(earnedIncome - personalExemption - standardDeduction, 0);

  // Apply tax brackets
  let tax = 0;
  const bracket = TAX_BRACKETS_2025.find(
    (b) => taxableIncome > b.min && taxableIncome <= b.max
  ) ?? TAX_BRACKETS_2025[TAX_BRACKETS_2025.length - 1];

  if (taxableIncome > 0) {
    tax = taxableIncome * bracket.rate - bracket.deduction;
  }

  // Standard tax credit
  tax = Math.max(tax - 70_000, 0);

  // Monthly
  return Math.round(tax / 12);
}
