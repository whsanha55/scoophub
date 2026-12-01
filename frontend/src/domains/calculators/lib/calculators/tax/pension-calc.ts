import { PENSION_CONSTANTS, getRetirementAge } from "@/domains/calculators/lib/data/tax/pension-data";

export interface PensionInput {
  birthYear: number; // 출생연도
  currentAge: number; // 현재 나이
  monthlyIncome: number; // 현재 월소득 (원)
  contributionMonths: number; // 현재까지 납입 개월 수
  expectedRetirementAge?: number; // 예상 은퇴 나이 (미입력 시 수급개시연령)
}

export interface PensionResult {
  // 기본 정보
  retirementAge: number; // 수급개시연령
  totalContributionMonths: number; // 총 예상 가입기간
  totalContributions: number; // 총 납입 보험료
  monthlyContribution: number; // 현재 월 보험료

  // 수령액
  normalMonthlyPension: number; // 정상 수령 월액
  normalYearlyPension: number; // 정상 수령 연액

  // 조기수령 비교 (1~5년)
  earlyPensions: {
    years: number;
    age: number;
    monthlyAmount: number;
    reductionRate: number;
  }[];

  // 연기수령 비교 (1~5년)
  delayedPensions: {
    years: number;
    age: number;
    monthlyAmount: number;
    increaseRate: number;
  }[];

  // 손익분기점 (조기 vs 정상, 정상 vs 연기)
  breakEvenAgeEarlyVsNormal: number; // 조기수령 누적 < 정상수령 누적 되는 나이
  breakEvenAgeNormalVsDelay: number; // 정상수령 누적 < 연기수령 누적 되는 나이
}

/**
 * Clamp monthly income to NPS upper/lower limits
 */
function clampIncome(income: number): number {
  return Math.min(
    Math.max(income, PENSION_CONSTANTS.lowerIncomeLimit),
    PENSION_CONSTANTS.upperIncomeLimit
  );
}

/**
 * Calculate basic pension amount (기본연금액)
 *
 * Formula:
 *   if n/12 >= 20: incomeReplacementRate × (A + B) × (1 + 0.05 × (n/12 - 20))
 *   if n/12 < 20:  (A + B) × incomeReplacementRate × (n/12) / 20
 *
 * A = average monthly income of all subscribers
 * B = individual average monthly income (clamped)
 * n = total contribution months
 */
function calculateBasicPension(
  clampedIncome: number,
  totalMonths: number
): number {
  const { incomeReplacementRate, averageMonthlyIncomeA } = PENSION_CONSTANTS;
  const A = averageMonthlyIncomeA;
  const B = clampedIncome;
  const years = totalMonths / 12;

  if (years >= 20) {
    return incomeReplacementRate * (A + B) * (1 + 0.05 * (years - 20));
  }
  return (A + B) * incomeReplacementRate * years / 20;
}

/**
 * Find break-even age where cumulative amount of optionB surpasses optionA.
 * optionA starts receiving earlier at startAgeA, optionB starts at startAgeB.
 */
function findBreakEvenAge(
  monthlyA: number,
  startAgeA: number,
  monthlyB: number,
  startAgeB: number
): number {
  let cumulativeA = 0;
  let cumulativeB = 0;

  // Simulate month by month from the earlier start age up to age 100
  const startAge = Math.min(startAgeA, startAgeB);
  const maxAge = 100;

  for (let age = startAge; age <= maxAge; age += 1 / 12) {
    if (age >= startAgeA) {
      cumulativeA += monthlyA;
    }
    if (age >= startAgeB) {
      cumulativeB += monthlyB;
    }

    // B surpasses A
    if (cumulativeB > cumulativeA && age >= startAgeB) {
      return Math.round(age);
    }
  }

  return maxAge;
}

export function calculatePension(input: PensionInput): PensionResult {
  const {
    birthYear,
    currentAge,
    monthlyIncome,
    contributionMonths,
    expectedRetirementAge,
  } = input;

  const retirementAge = getRetirementAge(birthYear);
  const effectiveRetirementAge = expectedRetirementAge ?? retirementAge;

  // Calculate total contribution months
  const remainingYears = Math.max(effectiveRetirementAge - currentAge, 0);
  const remainingMonths = remainingYears * 12;
  const totalContributionMonths = Math.min(
    contributionMonths + remainingMonths,
    PENSION_CONSTANTS.maxContributionMonths
  );

  // Monthly contribution (employee share = half of total rate)
  const clampedIncome = clampIncome(monthlyIncome);
  const monthlyContribution = Math.round(
    clampedIncome * PENSION_CONSTANTS.contributionRate * 0.5
  );

  // Total contributions
  const totalContributions = Math.round(
    monthlyContribution * totalContributionMonths
  );

  // Basic pension amount
  const basicPension = calculateBasicPension(
    clampedIncome,
    totalContributionMonths
  );
  const normalMonthlyPension = Math.round(basicPension);
  const normalYearlyPension = normalMonthlyPension * 12;

  // Early pensions (1~5 years earlier)
  const earlyPensions = Array.from(
    { length: PENSION_CONSTANTS.earlyMaxYears },
    (_, i) => {
      const years = i + 1;
      const reductionRate = PENSION_CONSTANTS.earlyReductionPerYear * years;
      const monthlyAmount = Math.round(
        normalMonthlyPension * (1 - reductionRate)
      );
      return {
        years,
        age: retirementAge - years,
        monthlyAmount,
        reductionRate,
      };
    }
  );

  // Delayed pensions (1~5 years later)
  const delayedPensions = Array.from(
    { length: PENSION_CONSTANTS.delayMaxYears },
    (_, i) => {
      const years = i + 1;
      const increaseRate = PENSION_CONSTANTS.delayIncreasePerYear * years;
      const monthlyAmount = Math.round(
        normalMonthlyPension * (1 + increaseRate)
      );
      return {
        years,
        age: retirementAge + years,
        monthlyAmount,
        increaseRate,
      };
    }
  );

  // Break-even: early (1 year) vs normal
  const breakEvenAgeEarlyVsNormal = findBreakEvenAge(
    earlyPensions[0].monthlyAmount,
    earlyPensions[0].age,
    normalMonthlyPension,
    retirementAge
  );

  // Break-even: normal vs delayed (5 years)
  const breakEvenAgeNormalVsDelay = findBreakEvenAge(
    normalMonthlyPension,
    retirementAge,
    delayedPensions[4].monthlyAmount,
    delayedPensions[4].age
  );

  return {
    retirementAge,
    totalContributionMonths,
    totalContributions,
    monthlyContribution,
    normalMonthlyPension,
    normalYearlyPension,
    earlyPensions,
    delayedPensions,
    breakEvenAgeEarlyVsNormal,
    breakEvenAgeNormalVsDelay,
  };
}
