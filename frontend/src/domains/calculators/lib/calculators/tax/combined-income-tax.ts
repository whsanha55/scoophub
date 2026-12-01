import { calculateTaxByBracket } from "@/domains/calculators/lib/data/tax/tax-brackets";
import { calculateEarnedIncomeDeduction } from "@/domains/calculators/lib/data/tax/earned-income-deduction";
import { DEDUCTIONS } from "@/domains/calculators/lib/data/tax/deductions";

export interface BusinessInput {
  revenue: number;
  expenseRate: number; // percentage
  taxPaid: number;
}

export interface CombinedIncomeInput {
  salary: number;
  salaryTaxPaid: number;
  businesses: BusinessInput[];
  dependents: number;
  nationalPension: number;
  healthInsurance: number;
  otherDeductions: number;
}

export interface CombinedIncomeResult {
  // Salary
  salaryIncome: number;
  earnedIncomeDeduction: number;
  // Business
  bizIncome: number;
  bizDetails: { revenue: number; expenses: number; income: number }[];
  // Combined
  totalIncome: number;
  personalExemption: number;
  totalDeduction: number;
  taxableIncome: number;
  calculatedTax: number;
  determinedTax: number;
  localTax: number;
  totalTax: number;
  // Prepaid
  totalPrepaid: number;
  refundOrPayment: number;
  isRefund: boolean;
  // Comparison
  salaryOnlyTax: number;
  additionalBurden: number;
  effectiveRate: number; // percent of biz revenue that goes to tax
}

function calculateTotalTax(
  totalIncome: number,
  dependents: number,
  nationalPension: number,
  healthInsurance: number,
  otherDeductions: number
) {
  const personalExemption = dependents * DEDUCTIONS.personalExemptionPerPerson;
  const totalDeduction = personalExemption + nationalPension + healthInsurance + otherDeductions;
  const taxableIncome = Math.max(totalIncome - totalDeduction, 0);
  const calculatedTax = calculateTaxByBracket(taxableIncome);
  const taxCredit = Math.min(calculatedTax * DEDUCTIONS.electronicFilingRate, DEDUCTIONS.electronicFilingCap);
  const determinedTax = Math.max(calculatedTax - taxCredit, 0);
  const localTax = Math.round(determinedTax * DEDUCTIONS.localIncomeTaxRate);
  const totalTax = determinedTax + localTax;
  return { personalExemption, totalDeduction, taxableIncome, calculatedTax, determinedTax, localTax, totalTax };
}

export function calculateCombinedIncomeTax(input: CombinedIncomeInput): CombinedIncomeResult {
  // Step 1: Earned income
  const earnedIncomeDeduction = calculateEarnedIncomeDeduction(input.salary);
  const salaryIncome = input.salary - earnedIncomeDeduction;

  // Step 2: Business income
  const bizDetails = input.businesses.map((biz) => {
    const expenses = Math.round(biz.revenue * (biz.expenseRate / 100));
    return { revenue: biz.revenue, expenses, income: biz.revenue - expenses };
  });
  const bizIncome = bizDetails.reduce((sum, d) => sum + d.income, 0);

  // Step 3: Total income
  const totalIncome = salaryIncome + bizIncome;

  // Step 4-8: Tax calculation
  const taxResult = calculateTotalTax(
    totalIncome,
    input.dependents,
    input.nationalPension,
    input.healthInsurance,
    input.otherDeductions
  );

  // Step 10: Total prepaid
  const bizTaxPaid = input.businesses.reduce((sum, b) => sum + b.taxPaid, 0);
  const totalPrepaid = input.salaryTaxPaid + bizTaxPaid;

  // Step 11: Refund
  const refundOrPayment = totalPrepaid - taxResult.totalTax;

  // Comparison: salary only
  const salaryOnlyResult = calculateTotalTax(
    salaryIncome,
    input.dependents,
    input.nationalPension,
    input.healthInsurance,
    input.otherDeductions
  );
  const salaryOnlyTax = salaryOnlyResult.totalTax;
  const additionalBurden = taxResult.totalTax - salaryOnlyTax;
  const totalBizRevenue = input.businesses.reduce((sum, b) => sum + b.revenue, 0);
  const effectiveRate = totalBizRevenue > 0 ? (additionalBurden / totalBizRevenue) * 100 : 0;

  return {
    salaryIncome,
    earnedIncomeDeduction,
    bizIncome,
    bizDetails,
    totalIncome,
    ...taxResult,
    totalPrepaid,
    refundOrPayment,
    isRefund: refundOrPayment >= 0,
    salaryOnlyTax,
    additionalBurden,
    effectiveRate: Math.round(effectiveRate * 10) / 10,
  };
}
