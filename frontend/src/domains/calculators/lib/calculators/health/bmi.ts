import type { BasicInput, BmiResult } from "@/domains/calculators/lib/data/health/types";
import { getBmiCategoryKR, getBmiCategoryWHO } from "@/domains/calculators/lib/data/health/bmi-ranges";

/**
 * Calculate BMI and related metrics
 * BMI = weightKg / (heightCm / 100)^2
 */
export function calculateBmi(input: BasicInput): BmiResult {
  const heightM = input.heightCm / 100;
  const bmi = input.weightKg / (heightM * heightM);

  const standardWeightBmi22 = 22 * heightM * heightM;
  const standardWeightBroca = calculateBroca(input.heightCm);

  return {
    bmi: Math.round(bmi * 100) / 100,
    categoryKR: getBmiCategoryKR(bmi),
    categoryWHO: getBmiCategoryWHO(bmi),
    standardWeightBmi22: Math.round(standardWeightBmi22 * 10) / 10,
    standardWeightBroca: Math.round(standardWeightBroca * 10) / 10,
    weightDiff:
      Math.round((input.weightKg - standardWeightBmi22) * 10) / 10,
  };
}

/**
 * Broca modified formula for standard weight
 * - height < 160cm: (height - 100)
 * - height 160~170cm: (height - 150) * 0.5 + 50
 * - height > 170cm: (height - 100) * 0.9
 * 기준: 식생활정보센터 다이어트넷, 대한비만학회
 */
function calculateBroca(heightCm: number): number {
  if (heightCm <= 150) return heightCm - 100;
  if (heightCm < 160) return (heightCm - 150) * 0.5 + 50;
  return (heightCm - 100) * 0.9;
}

/**
 * Generate weight change table: current +/- 10kg, 2kg intervals
 */
export function generateWeightTable(
  input: BasicInput
): { weight: number; bmi: number; categoryKR: string }[] {
  const rows: { weight: number; bmi: number; categoryKR: string }[] = [];
  const heightM = input.heightCm / 100;
  const start = Math.max(20, input.weightKg - 10);
  const end = Math.min(300, input.weightKg + 10);

  for (let w = start; w <= end; w += 2) {
    const bmi = w / (heightM * heightM);
    const category = getBmiCategoryKR(bmi);
    const labels: Record<string, string> = {
      underweight: "저체중",
      normal: "정상",
      overweight: "비만전단계",
      obese1: "1단계 비만",
      obese2: "2단계 비만",
      obese3: "3단계 비만",
    };
    rows.push({
      weight: w,
      bmi: Math.round(bmi * 100) / 100,
      categoryKR: labels[category] ?? category,
    });
  }
  return rows;
}
