// 인적공제 & 세액공제 상수
export const DEDUCTIONS = {
  personalExemptionPerPerson: 1_500_000,
  electronicFilingRate: 0.02,
  electronicFilingCap: 600_000,
  localIncomeTaxRate: 0.10,
  withholdingRate: 0.033,
} as const;

// 환급 대행 서비스 수수료 추정 (환급액 구간별 차등 적용)
// 출처: 공정위 제재 발표, 삼쩜삼 공식, 다수 소스 교차 검증
// 조사일: 2026-05-30
export const SAMJJEOMSAMM_FEE_RATES = {
  // 소액: 10만원 미만
  small: { min: 0.07, max: 0.10, typical: 0.085, threshold: 100_000 },
  // 중간: 10만원 이상 ~ 50만원 미만
  medium: { min: 0.10, max: 0.20, typical: 0.15, threshold: 500_000 },
  // 대액: 50만원 이상
  large: { min: 0.02, max: 0.033, typical: 0.025 },
} as const;
