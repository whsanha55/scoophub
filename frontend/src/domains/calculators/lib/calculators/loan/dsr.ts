import type { DSRInput, DSRResult, RepaymentMethod, LoanType } from "@/domains/calculators/lib/data/loan/types";
import { STRESS_DSR } from "@/domains/calculators/lib/data/loan/constants";

/**
 * Calculate annual repayment for a single loan
 */
function calcAnnualRepayment(
  balance: number, // 원
  annualRate: number, // %
  remainingYears: number,
  repaymentMethod: RepaymentMethod
): number {
  const r = annualRate / 100 / 12;
  const n = remainingYears * 12;

  if (n <= 0) return 0;

  switch (repaymentMethod) {
    case "equal_payment": {
      if (r === 0) return (balance / n) * 12;
      const monthly = balance * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1);
      return monthly * 12;
    }
    case "equal_principal": {
      // First year average: principal/n + avg interest
      const monthlyPrincipal = balance / n;
      const monthlyInterest = balance * r;
      return (monthlyPrincipal + monthlyInterest) * 12;
    }
    case "bullet": {
      // DSR for bullet: principal / min(remaining months, 60) + interest
      const repayMonths = Math.min(n, 60);
      const monthlyPrincipal = balance / repayMonths;
      const monthlyInterest = r === 0 ? 0 : balance * r;
      return (monthlyPrincipal + monthlyInterest) * 12;
    }
  }
}

/**
 * Get stress DSR additional rate based on region, loan type, and amount
 * 신용대출 잔액 1억 이하 시 스트레스 금리 미부과
 */
function getStressRate(region: "capital" | "non_capital", loanType: LoanType, loanAmount: number): number {
  const rates = region === "capital" ? STRESS_DSR.capital : STRESS_DSR.nonCapital;

  if (loanType === "credit") {
    // loanAmount is in 원, creditThreshold is in 만원
    return loanAmount > rates.creditThreshold * 10000 ? rates.credit : 0;
  }

  return rates.mortgage;
}

/**
 * Calculate max loan amount given DSR limit
 */
function calcMaxLoanAmount(
  annualIncome: number, // 원
  existingAnnualRepayment: number,
  dsrLimit: number, // %
  annualRate: number, // %
  termYears: number,
  repaymentMethod: RepaymentMethod
): number {
  const availableDSR = dsrLimit - (existingAnnualRepayment / annualIncome) * 100;
  if (availableDSR <= 0) return 0;

  const maxAnnualRepayment = annualIncome * availableDSR / 100;
  const maxMonthlyRepayment = maxAnnualRepayment / 12;

  const r = annualRate / 100 / 12;
  const n = termYears * 12;

  if (r === 0) return maxMonthlyRepayment * n;

  switch (repaymentMethod) {
    case "equal_payment": {
      return maxMonthlyRepayment * (Math.pow(1 + r, n) - 1) / (r * Math.pow(1 + r, n));
    }
    case "equal_principal": {
      // Approximate: monthlyPrincipal + balance * r <= maxMonthly
      // P/n + P*r <= maxMonthly => P * (1/n + r) <= maxMonthly
      return maxMonthlyRepayment / (1 / n + r);
    }
    case "bullet": {
      const repayMonths = Math.min(n, 60);
      // P/repayMonths + P*r <= maxMonthly
      return maxMonthlyRepayment / (1 / repayMonths + r);
    }
  }
}

/**
 * Calculate DSR
 */
export function calculateDSR(input: DSRInput): DSRResult {
  const annualIncome = input.annualIncome * 10000; // 만원 → 원
  const newLoanAmount = input.newLoan.amount * 10000;

  // Existing loans annual repayment
  const existingAnnualRepayment = input.existingLoans.reduce((sum, loan) => {
    return sum + calcAnnualRepayment(
      loan.balance * 10000,
      loan.annualRate,
      loan.remainingYears,
      loan.repaymentMethod
    );
  }, 0);

  // New loan annual repayment
  const newAnnualRepayment = calcAnnualRepayment(
    newLoanAmount,
    input.newLoan.annualRate,
    input.newLoan.termYears,
    input.newLoan.repaymentMethod
  );

  const existingDSR = annualIncome > 0 ? (existingAnnualRepayment / annualIncome) * 100 : 0;
  const newLoanDSR = annualIncome > 0 ? (newAnnualRepayment / annualIncome) * 100 : 0;
  const totalDSR = existingDSR + newLoanDSR;

  const limit = STRESS_DSR.dsrLimit.bank;
  const status: "safe" | "caution" | "over" =
    totalDSR <= limit * 0.8 ? "safe" : totalDSR <= limit ? "caution" : "over";

  // Max loan amount (no stress)
  const maxLoanAmount = calcMaxLoanAmount(
    annualIncome,
    existingAnnualRepayment,
    limit,
    input.newLoan.annualRate,
    input.newLoan.termYears,
    input.newLoan.repaymentMethod
  );

  // Stress DSR
  const stressRate = getStressRate(input.region, input.newLoan.type, newLoanAmount);
  const stressedRate = input.newLoan.annualRate + stressRate;

  const newAnnualRepaymentStress = calcAnnualRepayment(
    newLoanAmount,
    stressedRate,
    input.newLoan.termYears,
    input.newLoan.repaymentMethod
  );

  const totalDSRWithStress = existingDSR +
    (annualIncome > 0 ? (newAnnualRepaymentStress / annualIncome) * 100 : 0);

  const maxLoanWithStress = calcMaxLoanAmount(
    annualIncome,
    existingAnnualRepayment,
    limit,
    stressedRate,
    input.newLoan.termYears,
    input.newLoan.repaymentMethod
  );

  const limitReduction = maxLoanAmount - maxLoanWithStress;

  return {
    existingDSR: Math.round(existingDSR * 100) / 100,
    newLoanDSR: Math.round(newLoanDSR * 100) / 100,
    totalDSR: Math.round(totalDSR * 100) / 100,
    limit,
    status,
    maxLoanAmount: Math.round(maxLoanAmount),
    stressDSR: {
      applied: true,
      addedRate: stressRate,
      totalDSRWithStress: Math.round(totalDSRWithStress * 100) / 100,
      maxLoanWithStress: Math.round(maxLoanWithStress),
      limitReduction: Math.round(limitReduction),
    },
  };
}
