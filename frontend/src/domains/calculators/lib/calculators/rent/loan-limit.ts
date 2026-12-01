import { LOAN_TYPES } from "@/domains/calculators/lib/data/rent/rates";

export interface LoanLimitInput {
  annualIncome: number; // 만원
  existingMonthlyPayment: number; // 만원
  jeonseDeposit: number;
  loanType: "general" | "youth" | "newlywed";
  loanRate: number; // %
  dsrLimit: 30 | 40 | 50;
}

export interface LoanLimitResult {
  maxAnnualPayment: number;
  availableAnnualPayment: number;
  maxLoanByDSR: number;
  maxLoanByType: number;
  maxLoan: number;
  actualDSR: number;
  limitingFactor: "dsr" | "type_limit" | "deposit";
}

export function calculateLoanLimit(input: LoanLimitInput): LoanLimitResult {
  const loanTypeInfo = LOAN_TYPES.find((t) => t.id === input.loanType)!;

  const maxAnnualPayment = input.annualIncome * (input.dsrLimit / 100);
  const availableAnnualPayment =
    maxAnnualPayment - input.existingMonthlyPayment * 12;

  // Interest-only repayment assumption
  const maxLoanByDSR =
    input.loanRate > 0
      ? availableAnnualPayment / (input.loanRate / 100)
      : Infinity;

  const maxLoanByType = loanTypeInfo.maxAmount;

  const maxLoan = Math.max(
    0,
    Math.min(maxLoanByDSR, maxLoanByType, input.jeonseDeposit)
  );

  const actualDSR =
    input.annualIncome > 0
      ? ((maxLoan * (input.loanRate / 100) +
          input.existingMonthlyPayment * 12) /
          input.annualIncome) *
        100
      : 0;

  let limitingFactor: "dsr" | "type_limit" | "deposit";
  if (maxLoan === input.jeonseDeposit) {
    limitingFactor = "deposit";
  } else if (maxLoan === maxLoanByType) {
    limitingFactor = "type_limit";
  } else {
    limitingFactor = "dsr";
  }

  return {
    maxAnnualPayment,
    availableAnnualPayment,
    maxLoanByDSR: Math.round(maxLoanByDSR),
    maxLoanByType,
    maxLoan: Math.round(maxLoan),
    actualDSR: Math.round(actualDSR * 10) / 10,
    limitingFactor,
  };
}
