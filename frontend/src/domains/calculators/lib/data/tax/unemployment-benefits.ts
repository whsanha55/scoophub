// Unemployment benefit constants (2025~2026)
// 출처: https://www.moel.go.kr/faq/faqView.do?seqRepeat=204 | 조사일: 2026-03-20

export const UNEMPLOYMENT_BENEFITS = {
  2025: {
    dailyMax: 66_000,
    dailyMin: 64_192, // minimum wage 10,030 x 80% x 8h
    minimumWage: 10_030,
  },
  2026: {
    dailyMax: 68_100,
    dailyMin: 66_048, // minimum wage 10,320 x 80% x 8h
    minimumWage: 10_320,
  },
} as const;

// Benefit duration matrix
// [service period bracket][age group]
// 출처: https://easylaw.go.kr/CSP/CnpClsMain.laf?popMenu=ov&csmSeq=722&ccfNo=2&cciNo=3&cnpClsNo=1 | 조사일: 2026-03-20
export type AgeGroup = "under50" | "over50OrDisabled";
export type ServicePeriod = "under1" | "1to3" | "3to5" | "5to10" | "over10";

export const BENEFIT_DAYS: Record<ServicePeriod, Record<AgeGroup, number>> = {
  under1: { under50: 120, over50OrDisabled: 120 },
  "1to3": { under50: 150, over50OrDisabled: 180 },
  "3to5": { under50: 180, over50OrDisabled: 210 },
  "5to10": { under50: 210, over50OrDisabled: 240 },
  over10: { under50: 240, over50OrDisabled: 270 },
};

export function getServicePeriod(years: number): ServicePeriod {
  if (years < 1) return "under1";
  if (years < 3) return "1to3";
  if (years < 5) return "3to5";
  if (years < 10) return "5to10";
  return "over10";
}
