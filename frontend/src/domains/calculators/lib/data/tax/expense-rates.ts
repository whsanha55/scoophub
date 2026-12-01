// 업종별 경비율 (2024 귀속 기준, 2025 귀속은 2026.4 고시 예정)
// 출처: https://mob.tbht.hometax.go.kr/jsonAction.do?actionId=UTBRNAAZ61F001
// 출처: https://www.data.go.kr/data/15050748/fileData.do
// 조사일: 2026-03-17

export interface ExpenseRate {
  code: string;
  name: string;
  simpleRate: number;
  standardRate: number;
  threshold: number;
}

export const EXPENSE_RATES: ExpenseRate[] = [
  { code: "940909", name: "기타 자영업 (개발자, 디자이너 등)", simpleRate: 64.1, standardRate: 11.7, threshold: 24_000_000 },
  { code: "940903", name: "학원강사/과외", simpleRate: 64.1, standardRate: 11.7, threshold: 24_000_000 },
  { code: "940100", name: "작가/번역가", simpleRate: 72.8, standardRate: 16.4, threshold: 24_000_000 },
  { code: "940906", name: "배달라이더", simpleRate: 79.4, standardRate: 22.1, threshold: 24_000_000 },
  { code: "940914", name: "유튜버/BJ/인플루언서", simpleRate: 64.1, standardRate: 11.7, threshold: 24_000_000 },
  { code: "940902", name: "대리운전", simpleRate: 79.4, standardRate: 22.1, threshold: 24_000_000 },
  { code: "940911", name: "간병인/돌봄서비스", simpleRate: 64.1, standardRate: 11.7, threshold: 24_000_000 },
  { code: "940912", name: "보험설계사", simpleRate: 64.1, standardRate: 11.7, threshold: 75_000_000 },
  { code: "940600", name: "모델/배우/가수", simpleRate: 64.1, standardRate: 11.7, threshold: 24_000_000 },
  { code: "940300", name: "화가/사진작가/공예가", simpleRate: 72.8, standardRate: 16.4, threshold: 24_000_000 },
  { code: "523034", name: "온라인 쇼핑몰 (소매)", simpleRate: 86.6, standardRate: 13.2, threshold: 60_000_000 },
  { code: "701102", name: "부동산 임대업", simpleRate: 42.6, standardRate: 17.2, threshold: 24_000_000 },
  { code: "525101", name: "통신판매업", simpleRate: 82.5, standardRate: 12.3, threshold: 60_000_000 },
  { code: "722000", name: "소프트웨어 개발업", simpleRate: 64.1, standardRate: 11.7, threshold: 36_000_000 },
  { code: "749908", name: "컨설팅업", simpleRate: 64.1, standardRate: 11.7, threshold: 36_000_000 },
];

export function findExpenseRate(code: string): ExpenseRate | undefined {
  return EXPENSE_RATES.find((e) => e.code === code);
}

export function determineExpenseRateType(
  revenue: number,
  threshold: number
): "simple" | "standard" {
  return revenue < threshold ? "simple" : "standard";
}
