import type { LoanInput, RepaymentResult, LoanCalcResult, MonthlyScheduleRow } from "@/domains/calculators/lib/data/loan/types";

/**
 * Convert 만원 to 원
 */
function toWon(manwon: number): number {
  return manwon * 10000;
}

/**
 * Equal Payment (원리금균등상환)
 * Monthly payment = P * r * (1+r)^m / ((1+r)^m - 1)
 */
export function calculateEqualPayment(
  principalManwon: number,
  annualRate: number,
  termYears: number,
  gracePeriodYears: number
): RepaymentResult {
  const P = toWon(principalManwon);
  const r = annualRate / 100 / 12;
  const n = termYears * 12;
  const g = Math.min(gracePeriodYears, termYears - 1) * 12;
  const m = n - g; // repayment months

  const schedule: MonthlyScheduleRow[] = [];
  let balance = P;

  // Grace period: interest only
  for (let month = 1; month <= g; month++) {
    const interest = r === 0 ? 0 : Math.round(balance * r);
    schedule.push({
      month,
      payment: interest,
      principalPaid: 0,
      interestPaid: interest,
      remainingBalance: balance,
    });
  }

  // Repayment period
  let monthlyPayment: number;
  if (r === 0) {
    monthlyPayment = Math.round(P / m);
  } else {
    monthlyPayment = Math.round(
      P * r * Math.pow(1 + r, m) / (Math.pow(1 + r, m) - 1)
    );
  }

  for (let month = g + 1; month <= n; month++) {
    const interest = r === 0 ? 0 : Math.round(balance * r);
    let principalPaid = monthlyPayment - interest;
    // Last month: pay off remaining balance
    if (month === n) {
      principalPaid = balance;
      const payment = principalPaid + interest;
      schedule.push({
        month,
        payment,
        principalPaid,
        interestPaid: interest,
        remainingBalance: 0,
      });
    } else {
      balance -= principalPaid;
      schedule.push({
        month,
        payment: monthlyPayment,
        principalPaid,
        interestPaid: interest,
        remainingBalance: Math.max(0, balance),
      });
    }
  }

  const totalInterest = schedule.reduce((sum, row) => sum + row.interestPaid, 0);
  const totalPayment = P + totalInterest;

  return {
    method: "equal_payment",
    monthlyPaymentFirst: schedule[0]?.payment ?? 0,
    monthlyPaymentLast: schedule[schedule.length - 1]?.payment ?? 0,
    totalInterest,
    totalPayment,
    schedule,
  };
}

/**
 * Equal Principal (원금균등상환)
 * Monthly principal = P / m (constant)
 * Monthly interest = remaining balance * r
 */
export function calculateEqualPrincipal(
  principalManwon: number,
  annualRate: number,
  termYears: number,
  gracePeriodYears: number
): RepaymentResult {
  const P = toWon(principalManwon);
  const r = annualRate / 100 / 12;
  const n = termYears * 12;
  const g = Math.min(gracePeriodYears, termYears - 1) * 12;
  const m = n - g;

  const schedule: MonthlyScheduleRow[] = [];
  let balance = P;
  const monthlyPrincipal = Math.round(P / m);

  // Grace period
  for (let month = 1; month <= g; month++) {
    const interest = r === 0 ? 0 : Math.round(balance * r);
    schedule.push({
      month,
      payment: interest,
      principalPaid: 0,
      interestPaid: interest,
      remainingBalance: balance,
    });
  }

  // Repayment period
  for (let month = g + 1; month <= n; month++) {
    const interest = r === 0 ? 0 : Math.round(balance * r);
    let principal = monthlyPrincipal;
    // Last month: pay off remaining
    if (month === n) {
      principal = balance;
    }
    const payment = principal + interest;
    balance -= principal;
    schedule.push({
      month,
      payment,
      principalPaid: principal,
      interestPaid: interest,
      remainingBalance: Math.max(0, balance),
    });
  }

  const totalInterest = schedule.reduce((sum, row) => sum + row.interestPaid, 0);
  const totalPayment = P + totalInterest;

  return {
    method: "equal_principal",
    monthlyPaymentFirst: schedule[0]?.payment ?? 0,
    monthlyPaymentLast: schedule[schedule.length - 1]?.payment ?? 0,
    totalInterest,
    totalPayment,
    schedule,
  };
}

/**
 * Bullet (만기일시상환)
 * Monthly: interest only; Last month: principal + interest
 */
export function calculateBullet(
  principalManwon: number,
  annualRate: number,
  termYears: number
): RepaymentResult {
  const P = toWon(principalManwon);
  const r = annualRate / 100 / 12;
  const n = termYears * 12;

  const schedule: MonthlyScheduleRow[] = [];
  const monthlyInterest = r === 0 ? 0 : Math.round(P * r);

  for (let month = 1; month <= n; month++) {
    if (month < n) {
      schedule.push({
        month,
        payment: monthlyInterest,
        principalPaid: 0,
        interestPaid: monthlyInterest,
        remainingBalance: P,
      });
    } else {
      // Last month: principal + interest
      const payment = P + monthlyInterest;
      schedule.push({
        month,
        payment,
        principalPaid: P,
        interestPaid: monthlyInterest,
        remainingBalance: 0,
      });
    }
  }

  const totalInterest = monthlyInterest * n;
  const totalPayment = P + totalInterest;

  return {
    method: "bullet",
    monthlyPaymentFirst: schedule[0]?.payment ?? 0,
    monthlyPaymentLast: schedule[schedule.length - 1]?.payment ?? 0,
    totalInterest,
    totalPayment,
    schedule,
  };
}

/**
 * Calculate all 3 methods and compare
 */
export function calculateAllMethods(input: LoanInput): LoanCalcResult {
  // Auto-adjust grace period
  const adjustedGrace = Math.min(input.gracePeriodYears, input.termYears - 1);

  const equalPayment = calculateEqualPayment(
    input.principal, input.annualRate, input.termYears, adjustedGrace
  );
  const equalPrincipal = calculateEqualPrincipal(
    input.principal, input.annualRate, input.termYears, adjustedGrace
  );
  const bullet = calculateBullet(
    input.principal, input.annualRate, input.termYears
  );

  // Find recommendation (lowest total interest)
  const methods = [
    { method: "equal_payment" as const, interest: equalPayment.totalInterest },
    { method: "equal_principal" as const, interest: equalPrincipal.totalInterest },
    { method: "bullet" as const, interest: bullet.totalInterest },
  ];
  methods.sort((a, b) => a.interest - b.interest);
  const recommendation = methods[0].method;

  return {
    input: { ...input, gracePeriodYears: adjustedGrace },
    results: {
      equalPayment,
      equalPrincipal,
      bullet,
    },
    recommendation,
    interestDiff: {
      epVsBullet: bullet.totalInterest - equalPayment.totalInterest,
      eprVsBullet: bullet.totalInterest - equalPrincipal.totalInterest,
      epVsEpr: equalPayment.totalInterest - equalPrincipal.totalInterest,
    },
  };
}
