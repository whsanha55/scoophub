import { calculateTaxByBracket } from "@/domains/calculators/lib/data/tax/tax-brackets";
import { DEDUCTIONS } from "@/domains/calculators/lib/data/tax/deductions";

export interface FreelancerTaxInput {
  totalRevenue: number;
  expenseRateType: "simple" | "standard";
  simpleRate: number;
  standardRate: number;
  dependents: number;
  prepaidTax: number;
  nationalPension: number;
  healthInsurance: number;
  otherDeductions: number;
}

export interface FreelancerTaxResult {
  // Step 1
  expenses: number;
  // Step 2
  income: number;
  // Step 3
  personalExemption: number;
  pensionDeduction: number;
  healthDeduction: number;
  totalDeduction: number;
  // Step 4
  taxableIncome: number;
  // Step 5
  calculatedTax: number;
  // Step 6
  taxCredit: number;
  determinedTax: number;
  // Step 7
  localTax: number;
  // Step 8
  totalTax: number;
  // Step 9
  prepaidTax: number;
  refundOrPayment: number;
  isRefund: boolean;
}

export function calculateFreelancerTax(input: FreelancerTaxInput): FreelancerTaxResult {
  // Step 1: expenses
  const rate = input.expenseRateType === "simple" ? input.simpleRate : input.standardRate;
  const expenses = Math.round(input.totalRevenue * (rate / 100));

  // Step 2: income
  const income = input.totalRevenue - expenses;

  // Step 3: deductions
  const personalExemption = input.dependents * DEDUCTIONS.personalExemptionPerPerson;
  const pensionDeduction = input.nationalPension;
  const healthDeduction = input.healthInsurance;
  const totalDeduction = personalExemption + pensionDeduction + healthDeduction + input.otherDeductions;

  // Step 4: taxable income
  const taxableIncome = Math.max(income - totalDeduction, 0);

  // Step 5: calculated tax
  const calculatedTax = calculateTaxByBracket(taxableIncome);

  // Step 6: tax credit (전자신고세액공제: 산출세액×2%, 최대 60만원)
  const taxCredit = Math.min(calculatedTax * DEDUCTIONS.electronicFilingRate, DEDUCTIONS.electronicFilingCap);
  const determinedTax = Math.max(calculatedTax - taxCredit, 0);

  // Step 7: local income tax
  const localTax = Math.round(determinedTax * DEDUCTIONS.localIncomeTaxRate);

  // Step 8: total tax
  const totalTax = determinedTax + localTax;

  // Step 9: refund or payment
  const refundOrPayment = input.prepaidTax - totalTax;

  return {
    expenses,
    income,
    personalExemption,
    pensionDeduction,
    healthDeduction,
    totalDeduction,
    taxableIncome,
    calculatedTax,
    taxCredit,
    determinedTax,
    localTax,
    totalTax,
    prepaidTax: input.prepaidTax,
    refundOrPayment,
    isRefund: refundOrPayment >= 0,
  };
}
