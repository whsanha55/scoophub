import {
  calculateServiceYearDeduction,
  calculateConvertedSalaryDeduction,
} from "@/domains/calculators/lib/data/tax/severance-tax";
import { calculateTaxByBracket } from "@/domains/calculators/lib/data/tax/tax-brackets";

export interface SeveranceInput {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  monthlySalary: number;
  monthlyFixedAllowance: number;
  yearlyBonus: number;
  yearlyAnnualLeaveAllowance: number;
  monthlyOvertimePay: number;
}

export interface SeveranceResult {
  totalDays: number;
  yearsOfService: number; // tax-purpose ceiling integer
  threeMonthDays: number;
  threeMonthWages: number;
  dailyAvgWage: number;
  severancePay: number;
  // Retirement income tax
  retirementIncome: number;
  serviceYearDeduction: number;
  convertedSalary: number;
  convertedSalaryDeduction: number;
  taxBase: number;
  convertedTax: number;
  retirementIncomeTax: number;
  localIncomeTax: number;
  totalTax: number;
  netSeverancePay: number;
}

/**
 * Count calendar days in the 3 months prior to endDate.
 * e.g. endDate = 2026-03-20 → period = 2025-12-20 ~ 2026-03-20
 */
function getThreeMonthDays(endDate: Date): number {
  const threeMonthsAgo = new Date(endDate);
  threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
  return Math.round(
    (endDate.getTime() - threeMonthsAgo.getTime()) / (1000 * 60 * 60 * 24)
  );
}

export function calculateSeverance(input: SeveranceInput): SeveranceResult {
  const start = new Date(input.startDate);
  const end = new Date(input.endDate);

  // Step 1: Total days of service
  const totalDays = Math.round(
    (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
  );

  // Step 2: Service years for tax (ceiling)
  const yearsOfService = Math.ceil(totalDays / 365);

  // Step 3: 3-month calendar days
  const threeMonthDays = getThreeMonthDays(end);

  // Step 4: 3-month total wages
  const monthlyWage =
    input.monthlySalary + input.monthlyFixedAllowance + input.monthlyOvertimePay;
  const threeMonthWages =
    monthlyWage * 3 +
    (input.yearlyBonus * 3) / 12 +
    (input.yearlyAnnualLeaveAllowance * 3) / 12;

  // Step 5: Daily average wage
  const dailyAvgWage = Math.round(threeMonthWages / threeMonthDays);

  // Step 6: Severance pay
  const severancePay = Math.round(dailyAvgWage * 30 * (totalDays / 365));

  // Step 7: Retirement income tax
  const retirementIncome = severancePay;
  const serviceYearDeduction = calculateServiceYearDeduction(yearsOfService);
  const taxableAfterDeduction = Math.max(retirementIncome - serviceYearDeduction, 0);

  // Converted salary = (retirement income - service year deduction) / service years * 12
  const convertedSalary =
    yearsOfService > 0
      ? Math.round((taxableAfterDeduction / yearsOfService) * 12)
      : 0;

  const convertedSalaryDeduction = calculateConvertedSalaryDeduction(convertedSalary);
  const taxBase = Math.max(convertedSalary - convertedSalaryDeduction, 0);

  // Apply standard tax brackets to taxBase
  const convertedTax = Math.round(calculateTaxByBracket(taxBase));

  // Retirement income tax = convertedTax / 12 * service years
  const retirementIncomeTax =
    yearsOfService > 0
      ? Math.round((convertedTax / 12) * yearsOfService)
      : 0;

  // Local income tax = 10% of retirement income tax
  const localIncomeTax = Math.round(retirementIncomeTax * 0.1);

  const totalTax = retirementIncomeTax + localIncomeTax;
  const netSeverancePay = severancePay - totalTax;

  return {
    totalDays,
    yearsOfService,
    threeMonthDays,
    threeMonthWages: Math.round(threeMonthWages),
    dailyAvgWage,
    severancePay,
    retirementIncome,
    serviceYearDeduction,
    convertedSalary,
    convertedSalaryDeduction,
    taxBase,
    convertedTax,
    retirementIncomeTax,
    localIncomeTax,
    totalTax,
    netSeverancePay,
  };
}
