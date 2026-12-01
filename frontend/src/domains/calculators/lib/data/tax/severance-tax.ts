// Retirement income tax tables (2023.1.1~)
// 출처: https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=6444&cntntsId=7880 | 조사일: 2026-03-20

export interface DeductionBracket {
  min: number;
  max: number;
  base: number;
  rate: number;
}

// Service year deduction (근속연수공제)
export const SERVICE_YEAR_DEDUCTION: DeductionBracket[] = [
  { min: 0, max: 5, base: 0, rate: 1_000_000 },
  { min: 5, max: 10, base: 5_000_000, rate: 2_000_000 },
  { min: 10, max: 20, base: 15_000_000, rate: 2_500_000 },
  { min: 20, max: Infinity, base: 40_000_000, rate: 3_000_000 },
];

// Converted salary deduction (환산급여공제)
export const CONVERTED_SALARY_DEDUCTION: DeductionBracket[] = [
  { min: 0, max: 8_000_000, base: 0, rate: 1.0 },
  { min: 8_000_000, max: 70_000_000, base: 8_000_000, rate: 0.6 },
  { min: 70_000_000, max: 100_000_000, base: 45_200_000, rate: 0.55 },
  { min: 100_000_000, max: 300_000_000, base: 61_700_000, rate: 0.45 },
  { min: 300_000_000, max: Infinity, base: 151_700_000, rate: 0.35 },
];

export function calculateServiceYearDeduction(years: number): number {
  if (years <= 0) return 0;
  const bracket = SERVICE_YEAR_DEDUCTION.find(
    (b) => years > b.min && years <= b.max
  ) ?? SERVICE_YEAR_DEDUCTION[SERVICE_YEAR_DEDUCTION.length - 1];
  return bracket.base + bracket.rate * (years - bracket.min);
}

export function calculateConvertedSalaryDeduction(salary: number): number {
  if (salary <= 0) return 0;
  const bracket = CONVERTED_SALARY_DEDUCTION.find(
    (b) => salary > b.min && salary <= b.max
  ) ?? CONVERTED_SALARY_DEDUCTION[CONVERTED_SALARY_DEDUCTION.length - 1];
  return bracket.base + Math.round((salary - bracket.min) * bracket.rate);
}
