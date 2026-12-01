import type { BmiCategoryKR, BmiCategoryWHO, BmiRangeInfo } from "@/domains/calculators/lib/data/health/types";

/**
 * Korean Society for the Study of Obesity (KOSSO) BMI classification
 * Source: https://general.kosso.or.kr | Surveyed: 2026-03-21
 */
export const BMI_RANGES_KR: BmiRangeInfo[] = [
  {
    min: 0,
    max: 18.5,
    category: "underweight",
    label: "저체중",
    color: "#3B82F6",
    healthRisk: "영양결핍 위험",
  },
  {
    min: 18.5,
    max: 23,
    category: "normal",
    label: "정상",
    color: "#22C55E",
    healthRisk: "건강한 체중",
  },
  {
    min: 23,
    max: 25,
    category: "overweight",
    label: "비만전단계",
    color: "#EAB308",
    healthRisk: "과체중 주의",
  },
  {
    min: 25,
    max: 30,
    category: "obese1",
    label: "1단계 비만",
    color: "#F97316",
    healthRisk: "비만 관련 질환 위험 증가",
  },
  {
    min: 30,
    max: 35,
    category: "obese2",
    label: "2단계 비만",
    color: "#EF4444",
    healthRisk: "비만 관련 질환 높은 위험",
  },
  {
    min: 35,
    max: 100,
    category: "obese3",
    label: "3단계 비만",
    color: "#DC2626",
    healthRisk: "고도비만, 즉시 관리 필요",
  },
];

/**
 * WHO BMI classification boundaries
 */
export const BMI_BOUNDARIES_WHO: {
  category: BmiCategoryWHO;
  min: number;
  max: number;
  label: string;
}[] = [
  { category: "underweight", min: 0, max: 18.5, label: "저체중" },
  { category: "normal", min: 18.5, max: 25, label: "정상" },
  { category: "overweight", min: 25, max: 30, label: "과체중" },
  { category: "obese1", min: 30, max: 35, label: "1단계 비만" },
  { category: "obese2", min: 35, max: 40, label: "2단계 비만" },
  { category: "obese3", min: 40, max: 100, label: "3단계 비만" },
];

export function getBmiCategoryKR(bmi: number): BmiCategoryKR {
  if (bmi < 18.5) return "underweight";
  if (bmi < 23) return "normal";
  if (bmi < 25) return "overweight";
  if (bmi < 30) return "obese1";
  if (bmi < 35) return "obese2";
  return "obese3";
}

export function getBmiCategoryWHO(bmi: number): BmiCategoryWHO {
  if (bmi < 18.5) return "underweight";
  if (bmi < 25) return "normal";
  if (bmi < 30) return "overweight";
  if (bmi < 35) return "obese1";
  if (bmi < 40) return "obese2";
  return "obese3";
}

export function getBmiRangeInfoKR(bmi: number): BmiRangeInfo {
  return (
    BMI_RANGES_KR.find((r) => bmi >= r.min && bmi < r.max) ??
    BMI_RANGES_KR[BMI_RANGES_KR.length - 1]
  );
}

export const lastUpdated = "2026-03-21";
