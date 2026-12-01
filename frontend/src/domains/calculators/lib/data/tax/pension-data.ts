// 출처: https://www.nps.or.kr/jsppage/info/easy/easy_04_01.jsp | 조사일: 2026-03-21
// 출처: https://www.nps.or.kr/jsppage/info/easy/easy_04_02.jsp | 조사일: 2026-03-21

// 2026년 국민연금 기준 (개혁안 반영)
export const PENSION_CONSTANTS = {
  // 보험료율 (2026년: 9.5%, 매년 0.5%p 인상 → 2033년 13%)
  contributionRate: 0.095,

  // 소득대체율 (2026년: 41.5%, 매년 인하 → 목표 40%)
  incomeReplacementRate: 0.415,

  // 기본연금액 공식의 A값 (2025년 기준 전체가입자 평균소득월액)
  // 출처: https://www.nps.or.kr | 2026년 값은 추후 업데이트
  averageMonthlyIncomeA: 2_989_237,

  // 가입기간 상한 (개월)
  maxContributionMonths: 480, // 40년

  // 수급개시연령 (1969년 이후 출생자 기준)
  normalRetirementAge: 65,

  // 조기수령: 최대 5년 앞당김, 연 6% 감액
  earlyReductionPerYear: 0.06,
  earlyMaxYears: 5,

  // 연기수령: 최대 5년 연기, 연 7.2% 증액
  delayIncreasePerYear: 0.072,
  delayMaxYears: 5,

  // 최소 가입기간 (개월)
  minContributionMonths: 120, // 10년

  // 소득 상한/하한 (월, 2025.07~2026.06 적용)
  upperIncomeLimit: 6_370_000,
  lowerIncomeLimit: 400_000,
} as const;

// 출생연도별 수급개시연령
export const RETIREMENT_AGE_BY_BIRTH: { minYear: number; maxYear: number; age: number }[] = [
  { minYear: 0, maxYear: 1952, age: 60 },
  { minYear: 1953, maxYear: 1956, age: 61 },
  { minYear: 1957, maxYear: 1960, age: 62 },
  { minYear: 1961, maxYear: 1964, age: 63 },
  { minYear: 1965, maxYear: 1968, age: 64 },
  { minYear: 1969, maxYear: 9999, age: 65 },
];

export function getRetirementAge(birthYear: number): number {
  const bracket = RETIREMENT_AGE_BY_BIRTH.find(
    (b) => birthYear >= b.minYear && birthYear <= b.maxYear
  );
  return bracket?.age ?? 65;
}
