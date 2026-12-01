// Inheritance & Gift tax brackets (current law, 2025~2026)
// 출처: https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=6529&cntntsId=7957 | 조사일: 2026-03-20

export interface InheritanceTaxBracket {
  min: number;
  max: number;
  rate: number;
  deduction: number;
}

export const INHERITANCE_TAX_BRACKETS: InheritanceTaxBracket[] = [
  { min: 0, max: 100_000_000, rate: 0.10, deduction: 0 },
  { min: 100_000_000, max: 500_000_000, rate: 0.20, deduction: 10_000_000 },
  { min: 500_000_000, max: 1_000_000_000, rate: 0.30, deduction: 60_000_000 },
  { min: 1_000_000_000, max: 3_000_000_000, rate: 0.40, deduction: 160_000_000 },
  { min: 3_000_000_000, max: Infinity, rate: 0.50, deduction: 460_000_000 },
];

// Gift property deductions (aggregated over 10 years)
// 출처: https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2340&cntntsId=7728 | 조사일: 2026-03-20
export type DonorRelation = "spouse" | "adultChild" | "minorChild" | "grandparent" | "otherRelative";

export const GIFT_DEDUCTIONS: Record<DonorRelation, number> = {
  spouse: 600_000_000,
  adultChild: 50_000_000,
  minorChild: 20_000_000,
  grandparent: 50_000_000,
  otherRelative: 10_000_000,
};

export const DONOR_RELATION_LABELS: Record<DonorRelation, string> = {
  spouse: "배우자",
  adultChild: "성년 자녀 (직계비속)",
  minorChild: "미성년 자녀 (직계비속)",
  grandparent: "직계존속 (부모·조부모)",
  otherRelative: "기타 친족",
};

export function calculateInheritanceGiftTax(taxBase: number): number {
  if (taxBase <= 0) return 0;
  const bracket = INHERITANCE_TAX_BRACKETS.find(
    (b) => taxBase > b.min && taxBase <= b.max
  ) ?? INHERITANCE_TAX_BRACKETS[INHERITANCE_TAX_BRACKETS.length - 1];
  return taxBase * bracket.rate - bracket.deduction;
}
