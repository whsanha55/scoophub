// 출처: https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?mi=2308&cntntsId=7695 | 조사일: 2026-03-21

export const INTEREST_TAX_RATES = {
  // 일반과세: 소득세 14% + 지방소득세 1.4%
  normal: 0.154,
  // 세금우대: 농특세 포함 9.5% (조합 출자금, 조합원 적금 등)
  preferential: 0.095,
  // 비과세: 0% (장애인, 국가유공자, 기초수급자 등)
  taxFree: 0,
} as const;

export type InterestTaxType = keyof typeof INTEREST_TAX_RATES;

export const INTEREST_TAX_LABELS: Record<InterestTaxType, string> = {
  normal: "일반과세 (15.4%)",
  preferential: "세금우대 (9.5%)",
  taxFree: "비과세 (0%)",
};

// 복리 주기
export type CompoundFrequency = "monthly" | "quarterly" | "semiannual" | "annual";

export const COMPOUND_FREQUENCY_LABELS: Record<CompoundFrequency, string> = {
  monthly: "월복리",
  quarterly: "분기복리",
  semiannual: "반기복리",
  annual: "연복리",
};

export const COMPOUND_PERIODS_PER_YEAR: Record<CompoundFrequency, number> = {
  monthly: 12,
  quarterly: 4,
  semiannual: 2,
  annual: 1,
};
