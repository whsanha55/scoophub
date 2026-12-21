export interface TaxEvent {
  month: number;
  day: number;
  endDay?: number;
  title: string;
  description: string;
  target: string;
  category: "income" | "vat" | "local" | "insurance" | "other";
}

// Source: National Tax Service (https://www.nts.go.kr)
// Surveyed: 2026-03-19
export const TAX_CALENDAR: TaxEvent[] = [
  // January
  {
    month: 1,
    day: 1,
    endDay: 25,
    title: "부가가치세 확정신고·납부",
    description: "전년 7~12월분 부가세 확정 신고 및 납부 (일반과세자)",
    target: "일반과세자",
    category: "vat",
  },
  {
    month: 1,
    day: 1,
    endDay: 25,
    title: "간이과세자 부가세 신고·납부",
    description: "전년 1~12월분 부가세 신고 및 납부 (간이과세자)",
    target: "간이과세자",
    category: "vat",
  },
  // February
  {
    month: 2,
    day: 1,
    endDay: 28,
    title: "연말정산 환급",
    description: "회사를 통해 연말정산 환급금 수령 (근로소득자)",
    target: "직장인",
    category: "income",
  },
  // March
  {
    month: 3,
    day: 1,
    endDay: 31,
    title: "법인세 신고·납부",
    description: "전년도 법인소득에 대한 법인세 확정 신고 (12월 결산법인)",
    target: "법인사업자",
    category: "income",
  },
  // April
  {
    month: 4,
    day: 1,
    endDay: 25,
    title: "부가가치세 예정신고·납부",
    description: "1~3월분 부가세 예정 신고 및 납부",
    target: "일반과세자(법인)",
    category: "vat",
  },
  // May
  {
    month: 5,
    day: 1,
    endDay: 31,
    title: "종합소득세 확정신고·납부",
    description: "전년도 종합소득(사업·근로·기타 등)에 대한 확정 신고 및 납부. 프리랜서·N잡러 필수!",
    target: "프리랜서·N잡러·사업자",
    category: "income",
  },
  {
    month: 5,
    day: 1,
    endDay: 31,
    title: "개인지방소득세 신고·납부",
    description: "종합소득세와 함께 지방소득세 신고 (종합소득세의 10%)",
    target: "종합소득세 신고 대상자",
    category: "local",
  },
  // June
  {
    month: 6,
    day: 1,
    endDay: 30,
    title: "성실신고확인 대상자 종합소득세 신고",
    description: "성실신고확인 대상 사업자 종합소득세 확정 신고 (1개월 연장)",
    target: "성실신고확인 대상 사업자",
    category: "income",
  },
  // July
  {
    month: 7,
    day: 1,
    endDay: 25,
    title: "부가가치세 확정신고·납부",
    description: "1~6월분 부가세 확정 신고 및 납부 (일반과세자)",
    target: "일반과세자",
    category: "vat",
  },
  {
    month: 7,
    day: 16,
    endDay: 31,
    title: "재산세 1기분 납부",
    description: "주택·건물·선박 등에 대한 재산세 1기분 납부",
    target: "재산 소유자",
    category: "local",
  },
  // August
  {
    month: 8,
    day: 1,
    endDay: 31,
    title: "종합소득세 중간예납 고지",
    description: "전년도 종합소득세의 1/2을 11월에 납부하기 위한 고지서 발송 기간",
    target: "종합소득세 납부자",
    category: "income",
  },
  // September
  {
    month: 9,
    day: 16,
    endDay: 30,
    title: "재산세 2기분 납부",
    description: "주택·토지에 대한 재산세 2기분 납부",
    target: "재산 소유자",
    category: "local",
  },
  // October
  {
    month: 10,
    day: 1,
    endDay: 25,
    title: "부가가치세 예정신고·납부",
    description: "7~9월분 부가세 예정 신고 및 납부",
    target: "일반과세자(법인)",
    category: "vat",
  },
  // November
  {
    month: 11,
    day: 1,
    endDay: 30,
    title: "종합소득세 중간예납 납부",
    description: "전년도 종합소득세의 1/2 납부 (중간예납 대상자)",
    target: "프리랜서·사업자",
    category: "income",
  },
  // December
  {
    month: 12,
    day: 1,
    endDay: 31,
    title: "연말정산 준비",
    description: "연말정산 간소화 자료 확인 및 증빙서류 준비. 홈택스에서 자료 조회 가능 (1월 15일~)",
    target: "직장인",
    category: "income",
  },
];

export const CATEGORY_LABELS: Record<TaxEvent["category"], string> = {
  income: "소득세",
  vat: "부가세",
  local: "지방세",
  insurance: "4대보험",
  other: "기타",
};

export const CATEGORY_COLORS: Record<TaxEvent["category"], string> = {
  income: "bg-tone-blue text-tone-blue-fg border-tone-blue-fg/30",
  vat: "bg-tone-green text-tone-green-fg border-tone-green-fg/30",
  local: "bg-tone-purple text-tone-purple-fg border-tone-purple-fg/30",
  insurance: "bg-tone-orange text-tone-orange-fg border-tone-orange-fg/30",
  other: "bg-tone-gray text-tone-gray-fg border-tone-gray-fg/30",
};
