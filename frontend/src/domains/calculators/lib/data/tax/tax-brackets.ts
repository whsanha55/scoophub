// 종합소득세 세율표 (2025 귀속 / 2026년 신고)
// 출처: https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2227&cntntsId=7667
// 조사일: 2026-03-17

export interface TaxBracket {
  min: number;
  max: number;
  rate: number;
  deduction: number;
}

export const TAX_BRACKETS_2025: TaxBracket[] = [
  { min: 0, max: 14_000_000, rate: 0.06, deduction: 0 },
  { min: 14_000_000, max: 50_000_000, rate: 0.15, deduction: 1_260_000 },
  { min: 50_000_000, max: 88_000_000, rate: 0.24, deduction: 5_760_000 },
  { min: 88_000_000, max: 150_000_000, rate: 0.35, deduction: 15_440_000 },
  { min: 150_000_000, max: 300_000_000, rate: 0.38, deduction: 19_940_000 },
  { min: 300_000_000, max: 500_000_000, rate: 0.40, deduction: 25_940_000 },
  { min: 500_000_000, max: 1_000_000_000, rate: 0.42, deduction: 35_940_000 },
  { min: 1_000_000_000, max: Infinity, rate: 0.45, deduction: 65_940_000 },
];

export function calculateTaxByBracket(taxableIncome: number): number {
  if (taxableIncome <= 0) return 0;

  const bracket = TAX_BRACKETS_2025.find(
    (b) => taxableIncome > b.min && taxableIncome <= b.max
  ) ?? TAX_BRACKETS_2025[TAX_BRACKETS_2025.length - 1];

  return taxableIncome * bracket.rate - bracket.deduction;
}
