/**
 * Stress DSR constants
 * > Source: https://www.fsc.go.kr/no010101/84617 | Surveyed: 2026-03-21
 */
export const STRESS_DSR = {
  stressRate: 1.50, // %
  capital: { mortgage: 1.50, credit: 1.50, creditThreshold: 10000 },
  nonCapital: { mortgage: 0.75, credit: 0.75, creditThreshold: 10000 },
  dsrLimit: { bank: 40, nonBank: 50 },
} as const;

/**
 * Default prepayment fee rates
 * > Source: https://obank.kbstar.com/quics?page=C016694 | Surveyed: 2026-03-21
 */
export const PREPAYMENT_FEE_DEFAULTS = {
  mortgage: 0.58,   // % (2025 revised, KB standard)
  credit: 0.02,
  feePeriodYears: 3,
} as const;

/** Loan type labels */
export const LOAN_TYPE_LABELS: Record<string, string> = {
  mortgage: "주택담보대출",
  credit: "신용대출",
  jeonse: "전세대출",
  auto: "자동차할부",
  student: "학자금대출",
  card: "카드론",
} as const;

/** Repayment method labels */
export const REPAYMENT_METHOD_LABELS: Record<string, string> = {
  equal_payment: "원리금균등",
  equal_principal: "원금균등",
  bullet: "만기일시",
} as const;

/** Default loan input values */
export const DEFAULT_LOAN_INPUT = {
  principal: 30000,     // 3억 (만원)
  annualRate: 4.0,      // %
  termYears: 30,
  gracePeriodYears: 0,
} as const;

/** Default DSR input values */
export const DEFAULT_DSR_INPUT = {
  annualIncome: 5000,   // 만원
  region: "capital" as const,
  newLoan: {
    type: "mortgage" as const,
    amount: 30000,
    annualRate: 4.0,
    termYears: 30,
    repaymentMethod: "equal_payment" as const,
  },
} as const;
