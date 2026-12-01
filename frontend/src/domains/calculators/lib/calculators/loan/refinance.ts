import type { RefinanceInput, RefinanceResult, RepaymentMethod } from "@/domains/calculators/lib/data/loan/types";

/**
 * Calculate total interest for a loan over remaining period
 */
function calcTotalInterest(
  balance: number,
  annualRate: number,
  termYears: number,
  method: RepaymentMethod
): { totalInterest: number; monthlyPayments: number[] } {
  const r = annualRate / 100 / 12;
  const n = termYears * 12;
  const monthlyPayments: number[] = [];
  let remaining = balance;
  let totalInterest = 0;

  if (method === "bullet") {
    const monthlyInterest = r === 0 ? 0 : Math.round(balance * r);
    for (let i = 0; i < n; i++) {
      monthlyPayments.push(monthlyInterest);
      totalInterest += monthlyInterest;
    }
    return { totalInterest, monthlyPayments };
  }

  if (method === "equal_payment") {
    const monthly = r === 0
      ? Math.round(balance / n)
      : Math.round(balance * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1));

    for (let i = 0; i < n; i++) {
      const interest = r === 0 ? 0 : Math.round(remaining * r);
      const principal = i === n - 1 ? remaining : monthly - interest;
      totalInterest += interest;
      remaining -= principal;
      monthlyPayments.push(monthly);
    }
    return { totalInterest, monthlyPayments };
  }

  // equal_principal
  const monthlyPrincipal = Math.round(balance / n);
  for (let i = 0; i < n; i++) {
    const interest = r === 0 ? 0 : Math.round(remaining * r);
    const principal = i === n - 1 ? remaining : monthlyPrincipal;
    totalInterest += interest;
    remaining -= principal;
    monthlyPayments.push(principal + interest);
  }
  return { totalInterest, monthlyPayments };
}

/**
 * Calculate refinance simulation (대환대출 손익분석)
 */
export function calculateRefinance(input: RefinanceInput): RefinanceResult {
  const balance = input.existing.balance * 10000; // 만원 → 원

  // Existing loan: remaining interest
  const existing = calcTotalInterest(
    balance,
    input.existing.annualRate,
    input.existing.remainingYears,
    input.existing.repaymentMethod
  );

  // New loan: total interest
  const newLoan = calcTotalInterest(
    balance,
    input.new.annualRate,
    input.new.termYears,
    input.new.repaymentMethod
  );

  // Prepayment fee
  const feePeriodDays = input.existing.feePeriodYears * 365;
  const elapsedDays = input.existing.elapsedMonths * 30;
  const remainingDays = Math.max(0, feePeriodDays - elapsedDays);
  const prepaymentFee = remainingDays <= 0
    ? 0
    : Math.round(balance * (input.existing.prepaymentFeeRate / 100) * (remainingDays / feePeriodDays));

  const existingTotalCost = existing.totalInterest;
  const newTotalCost = newLoan.totalInterest + prepaymentFee;
  const savings = existingTotalCost - newTotalCost;

  // Verdict
  let verdict: "refinance" | "keep" | "neutral";
  if (Math.abs(savings) < existingTotalCost * 0.01) {
    verdict = "neutral";
  } else if (savings > 0) {
    verdict = "refinance";
  } else {
    verdict = "keep";
  }

  // Break-even month: when new cumulative cost < existing cumulative cost
  const maxMonths = Math.max(
    input.existing.remainingYears * 12,
    input.new.termYears * 12
  );

  const monthlyCostComparison: { month: number; existingCumulative: number; newCumulative: number }[] = [];
  let existCum = 0;
  let newCum = prepaymentFee; // new starts with prepayment fee
  let breakEvenMonth: number | null = null;

  for (let m = 0; m < maxMonths; m++) {
    existCum += existing.monthlyPayments[m] ?? 0;
    newCum += newLoan.monthlyPayments[m] ?? 0;

    // Sample every 12 months or first 12 months
    if (m < 12 || (m + 1) % 12 === 0) {
      monthlyCostComparison.push({
        month: m + 1,
        existingCumulative: existCum,
        newCumulative: newCum,
      });
    }

    if (breakEvenMonth === null && newCum < existCum) {
      breakEvenMonth = m + 1;
    }
  }

  return {
    existingTotalInterest: existing.totalInterest,
    newTotalInterest: newLoan.totalInterest,
    prepaymentFee,
    existingTotalCost,
    newTotalCost,
    savings,
    verdict,
    breakEvenMonth,
    monthlyCostComparison,
  };
}
