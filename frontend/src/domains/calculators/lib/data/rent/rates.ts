// External rate configuration
// Source: Bank of Korea, NTS, KHUG | Surveyed: 2026-03-17

export const RATES = {
  baseRate: 2.5, // Bank of Korea base rate (%)
  legalConversionRate: 4.5, // Legal conversion rate cap = base + 2%
  defaultJeonseLoanRate: 4.0, // Market jeonse loan rate (%)
  guaranteeInsuranceRate: 0.128, // HUG default rate (%)
  opportunityCostRate: 3.0, // Savings deposit rate (%)
  taxDeduction: {
    maxIncome: 8000, // Max gross salary (만원)
    maxDeductionBase: 1000, // Annual deduction cap (만원)
    highRate: 0.17, // Rate for income ≤ 5,500만
    lowRate: 0.15, // Rate for income > 5,500만
    incomeThreshold: 5500, // Income threshold (만원)
  },
} as const;

export interface LoanType {
  id: "general" | "youth" | "newlywed";
  label: string;
  defaultRate: number;
  rateRange: [number, number];
  maxAmount: number; // 만원
}

// Source: Korea Housing Finance Corporation | Surveyed: 2026-03-17
export const LOAN_TYPES: LoanType[] = [
  {
    id: "general",
    label: "일반 시중은행",
    defaultRate: 4.0,
    rateRange: [3.5, 5.5],
    maxAmount: 50000,
  },
  {
    id: "youth",
    label: "청년버팀목",
    defaultRate: 2.5,
    rateRange: [2.0, 3.1],
    maxAmount: 12000,
  },
  {
    id: "newlywed",
    label: "신혼부부 전용",
    defaultRate: 2.1,
    rateRange: [1.5, 2.7],
    maxAmount: 30000,
  },
];

export interface GuaranteeInsurer {
  id: "hug" | "sgi" | "hf";
  label: string;
  rateRange: [number, number];
  defaultRate: number;
  features: string;
}

// Source: Each institution's official site | Surveyed: 2026-03-17
export const GUARANTEE_INSURERS: GuaranteeInsurer[] = [
  {
    id: "hug",
    label: "HUG (주택도시보증공사)",
    rateRange: [0.111, 0.211],
    defaultRate: 0.128,
    features: "가장 보편적, 가입 조건 넓음",
  },
  {
    id: "sgi",
    label: "SGI (서울보증)",
    rateRange: [0.183, 0.208],
    defaultRate: 0.195,
    features: "심사 빠름, 고가 전세 가능",
  },
  {
    id: "hf",
    label: "HF (한국주택금융공사)",
    rateRange: [0.04, 0.18],
    defaultRate: 0.1,
    features: "요율 가장 낮음, 가입 조건 까다로움",
  },
];
