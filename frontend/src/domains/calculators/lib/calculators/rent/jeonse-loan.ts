import { LOAN_TYPES, type LoanType } from "@/domains/calculators/lib/data/rent/rates";

export interface JeonseLoanInput {
  jeonseDeposit: number; // 만원
  ownCapital: number;
  loanType: "general" | "youth" | "newlywed";
  loanRate: number; // %
  loanPeriodYears: 1 | 2 | 4;
}

export interface JeonseLoanResult {
  loanAmount: number;
  extraCapitalNeeded: number;
  monthlyInterest: number;
  totalInterest: number;
  loanTypeInfo: LoanType;
}

export function calculateJeonseLoan(input: JeonseLoanInput): JeonseLoanResult {
  const loanTypeInfo = LOAN_TYPES.find((t) => t.id === input.loanType)!;
  const rawLoan = input.jeonseDeposit - input.ownCapital;
  const loanAmount = Math.min(Math.max(0, rawLoan), loanTypeInfo.maxAmount);
  const extraCapitalNeeded = Math.max(0, rawLoan - loanTypeInfo.maxAmount);

  const monthlyInterest = (loanAmount * (input.loanRate / 100)) / 12;
  const totalInterest = monthlyInterest * input.loanPeriodYears * 12;

  return {
    loanAmount,
    extraCapitalNeeded,
    monthlyInterest,
    totalInterest,
    loanTypeInfo,
  };
}

export interface LoanComparisonRow {
  type: LoanType;
  loanAmount: number;
  extraCapitalNeeded: number;
  monthlyInterest: number;
  totalInterest: number;
}

export function compareLoanTypes(
  jeonseDeposit: number,
  ownCapital: number,
  loanPeriodYears: 1 | 2 | 4
): LoanComparisonRow[] {
  return LOAN_TYPES.map((type) => {
    const result = calculateJeonseLoan({
      jeonseDeposit,
      ownCapital,
      loanType: type.id,
      loanRate: type.defaultRate,
      loanPeriodYears,
    });
    return {
      type,
      loanAmount: result.loanAmount,
      extraCapitalNeeded: result.extraCapitalNeeded,
      monthlyInterest: result.monthlyInterest,
      totalInterest: result.totalInterest,
    };
  });
}
