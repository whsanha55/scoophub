// 근로소득공제 테이블
// 출처: https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2304&cntntsId=7818
// 조사일: 2026-03-17

interface EarnedIncomeDeductionBracket {
  min: number;
  max: number;
  rate: number;
  base: number;
}

const EARNED_INCOME_DEDUCTION: EarnedIncomeDeductionBracket[] = [
  { min: 0, max: 5_000_000, rate: 0.70, base: 0 },
  { min: 5_000_000, max: 15_000_000, rate: 0.40, base: 3_500_000 },
  { min: 15_000_000, max: 45_000_000, rate: 0.15, base: 7_500_000 },
  { min: 45_000_000, max: 100_000_000, rate: 0.05, base: 12_000_000 },
  { min: 100_000_000, max: Infinity, rate: 0.02, base: 14_750_000 },
];

export function calculateEarnedIncomeDeduction(salary: number): number {
  if (salary <= 0) return 0;

  const bracket = EARNED_INCOME_DEDUCTION.find(
    (b) => salary > b.min && salary <= b.max
  ) ?? EARNED_INCOME_DEDUCTION[EARNED_INCOME_DEDUCTION.length - 1];

  return bracket.base + (salary - bracket.min) * bracket.rate;
}
