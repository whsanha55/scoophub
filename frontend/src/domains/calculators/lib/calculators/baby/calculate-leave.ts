import { PARENTAL_LEAVE_RATES } from "@/domains/calculators/lib/data/baby/parental-leave";

// Standard parental leave pay for a single month
export function calculateStandardMonthly(salary: number, month: number): number {
  const { periods } = PARENTAL_LEAVE_RATES.standard;
  const period = periods.find((p) => month >= p.fromMonth && month <= p.toMonth);
  if (!period) return 0;

  const raw = salary * period.rate;
  return Math.max(Math.min(raw, period.upperLimit), period.lowerLimit);
}

// 6+6 parental leave pay for a single month
export function calculateSixPlusSixMonthly(salary: number, month: number): number {
  const { periods } = PARENTAL_LEAVE_RATES.sixPlusSix;
  const sixPlusSixPeriod = periods.find((p) => p.month === month);

  if (sixPlusSixPeriod) {
    const raw = salary * 1.0;
    return Math.max(Math.min(raw, sixPlusSixPeriod.upperLimit), 70);
  }

  // After 6 months, fall back to standard
  return calculateStandardMonthly(salary, month);
}

// Calculate total leave pay for one person
export function calculateLeavePay(
  salary: number,
  durationMonths: number,
  useSixPlusSix: boolean
): number[] {
  const monthly: number[] = [];
  for (let m = 1; m <= durationMonths; m++) {
    monthly.push(
      useSixPlusSix
        ? calculateSixPlusSixMonthly(salary, m)
        : calculateStandardMonthly(salary, m)
    );
  }
  return monthly;
}

// Full leave calculation with comparison
export function calculateLeaveResult(input: {
  salary: number;
  leaveDuration: number;
  spouseLeave: boolean;
  spouseSalary: number;
  spouseLeaveDuration: number;
  childAgeMonths: number;
}) {
  const { salary, leaveDuration, spouseLeave, spouseSalary, spouseLeaveDuration, childAgeMonths } = input;

  const isEligibleForSixPlusSix =
    spouseLeave && childAgeMonths <= PARENTAL_LEAVE_RATES.sixPlusSix.maxChildAgeMonths;

  // Self standard
  const selfStandard = calculateLeavePay(salary, leaveDuration, false);
  const selfSixPlusSix = isEligibleForSixPlusSix
    ? calculateLeavePay(salary, leaveDuration, true)
    : selfStandard;

  // Spouse
  const spouseStandard = spouseLeave
    ? calculateLeavePay(spouseSalary, spouseLeaveDuration, false)
    : [];
  const spouseSixPlusSix = spouseLeave && isEligibleForSixPlusSix
    ? calculateLeavePay(spouseSalary, spouseLeaveDuration, true)
    : spouseStandard;

  const standardTotal =
    selfStandard.reduce((a, b) => a + b, 0) +
    spouseStandard.reduce((a, b) => a + b, 0);

  const sixPlusSixTotal =
    selfSixPlusSix.reduce((a, b) => a + b, 0) +
    spouseSixPlusSix.reduce((a, b) => a + b, 0);

  return {
    selfStandard,
    selfSixPlusSix,
    spouseStandard,
    spouseSixPlusSix,
    standardTotal,
    sixPlusSixTotal,
    difference: sixPlusSixTotal - standardTotal,
    isEligibleForSixPlusSix,
  };
}
