/** Repayment method */
export type RepaymentMethod = "equal_payment" | "equal_principal" | "bullet";

/** Loan type */
export type LoanType = "mortgage" | "credit" | "jeonse" | "auto" | "student" | "card";

/** Main calculator input */
export interface LoanInput {
  principal: number;        // loan amount (만원)
  annualRate: number;       // annual rate (%)
  termYears: number;        // loan term (years)
  gracePeriodYears: number; // grace period (years)
}

/** Monthly schedule row */
export interface MonthlyScheduleRow {
  month: number;
  payment: number;          // monthly payment (원)
  principalPaid: number;    // principal paid (원)
  interestPaid: number;     // interest paid (원)
  remainingBalance: number; // remaining balance (원)
}

/** Result per repayment method */
export interface RepaymentResult {
  method: RepaymentMethod;
  monthlyPaymentFirst: number;
  monthlyPaymentLast: number;
  totalInterest: number;
  totalPayment: number;
  schedule: MonthlyScheduleRow[];
}

/** Main calculation result */
export interface LoanCalcResult {
  input: LoanInput;
  results: {
    equalPayment: RepaymentResult;
    equalPrincipal: RepaymentResult;
    bullet: RepaymentResult;
  };
  recommendation: RepaymentMethod;
  interestDiff: {
    epVsBullet: number;
    eprVsBullet: number;
    epVsEpr: number;
  };
}

/** DSR input */
export interface DSRInput {
  annualIncome: number;
  newLoan: {
    type: LoanType;
    amount: number;
    annualRate: number;
    termYears: number;
    repaymentMethod: RepaymentMethod;
  };
  existingLoans: {
    type: LoanType;
    balance: number;
    annualRate: number;
    remainingYears: number;
    repaymentMethod: RepaymentMethod;
  }[];
  region: "capital" | "non_capital";
}

/** DSR result */
export interface DSRResult {
  existingDSR: number;
  newLoanDSR: number;
  totalDSR: number;
  limit: number;
  status: "safe" | "caution" | "over";
  maxLoanAmount: number;
  stressDSR: {
    applied: boolean;
    addedRate: number;
    totalDSRWithStress: number;
    maxLoanWithStress: number;
    limitReduction: number;
  };
}

/** Prepayment fee input */
export interface PrepaymentFeeInput {
  balance: number;
  prepaymentAmount: number;
  feeRate: number;
  feePeriodYears: number;
  elapsedDays: number;
}

/** Prepayment fee result */
export interface PrepaymentFeeResult {
  grossFee: number;
  exemptionRate: number;
  netFee: number;
  remainingDays: number;
}

/** Refinance input */
export interface RefinanceInput {
  existing: {
    balance: number;
    annualRate: number;
    remainingYears: number;
    repaymentMethod: RepaymentMethod;
    prepaymentFeeRate: number;
    elapsedMonths: number;
    feePeriodYears: number;
  };
  new: {
    annualRate: number;
    termYears: number;
    repaymentMethod: RepaymentMethod;
  };
}

/** Refinance result */
export interface RefinanceResult {
  existingTotalInterest: number;
  newTotalInterest: number;
  prepaymentFee: number;
  existingTotalCost: number;
  newTotalCost: number;
  savings: number;
  verdict: "refinance" | "keep" | "neutral";
  breakEvenMonth: number | null;
  monthlyCostComparison: {
    month: number;
    existingCumulative: number;
    newCumulative: number;
  }[];
}
