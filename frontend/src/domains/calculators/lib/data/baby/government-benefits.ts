import type { GovernmentBenefits } from "@/domains/calculators/lib/data/baby/types";

// 2026년 정부 지원금 데이터
// 출처: 보건복지부 https://www.mohw.go.kr | 조사일: 2026-03-16
export const GOVERNMENT_BENEFITS: GovernmentBenefits = {
  lastUpdated: "2026-03-16",
  year: 2026,
  parentalAllowance: {
    age0MonthlyAmount: 100, // 만원 (0세 월 100만원)
    age1MonthlyAmount: 50,  // 만원 (1세 월 50만원)
    durationMonths: 12,     // 각 연령별 12개월
  },
  childAllowance: {
    baseMonthlyAmount: 10,  // 만원 (월 10만원)
    regionalBonus: {
      metropolitan: 0,             // 수도권 추가 없음
      nonMetropolitan: 0.5,        // 비수도권 +0.5만원
      depopulationPreferred: 1,    // 인구감소지역 우선 +1만원
      depopulationSpecial: 2,      // 인구감소지역 특별 +2만원
    },
    maxAgeMonths: 108, // 만 9세 (108개월)
  },
  firstMeetVoucher: {
    firstChild: 200,    // 만원 (첫째 200만원)
    secondOrMore: 300,  // 만원 (둘째 이상 300만원)
  },
};
