import type { BasicInput, NavyInput, BodyFatResult } from "@/domains/calculators/lib/data/health/types";
import { getBodyFatCategory } from "@/domains/calculators/lib/data/health/body-fat-ranges";

/**
 * Body fat percentage using Deurenberg formula (BMI-based)
 * BF% = 1.20 * BMI + 0.23 * age - 10.8 * sex - 5.4
 * sex: male = 1, female = 0
 *
 * Source: Deurenberg P et al. Br J Nutr. 1991;65(2):105-14
 */
export function calculateBodyFatBmi(input: BasicInput): BodyFatResult {
  const heightM = input.heightCm / 100;
  const bmi = input.weightKg / (heightM * heightM);
  const sexFactor = input.gender === "male" ? 1 : 0;

  const bodyFatPercent =
    1.2 * bmi + 0.23 * input.age - 10.8 * sexFactor - 5.4;
  const clampedPercent = Math.max(0, Math.round(bodyFatPercent * 10) / 10);

  const fatMassKg =
    Math.round((input.weightKg * clampedPercent) / 100 * 10) / 10;
  const leanMassKg =
    Math.round((input.weightKg - fatMassKg) * 10) / 10;

  return {
    bodyFatPercent: clampedPercent,
    category: getBodyFatCategory(clampedPercent, input.gender),
    fatMassKg,
    leanMassKg,
  };
}

/**
 * Body fat percentage using US Navy method (Hodgdon-Beckett)
 * All measurements converted to inches (공식 기준 단위)
 *
 * Male: 86.010 * log10(waist - neck) - 70.041 * log10(height) + 36.76
 * Female: 163.205 * log10(waist + hip - neck) - 97.684 * log10(height) - 78.387
 *
 * Source: Hodgdon JA, Beckett MB. Naval Health Research Center, 1984
 */
export function calculateBodyFatNavy(
  input: NavyInput,
  weightKg: number
): BodyFatResult | null {
  const { gender, neckCm, waistCm, hipCm } = input;

  // Convert cm to inches (Navy formula uses inches)
  const heightIn = input.heightCm / 2.54;
  const waistIn = waistCm / 2.54;
  const neckIn = neckCm / 2.54;
  const hipIn = (hipCm ?? 0) / 2.54;

  // Validation
  if (waistIn - neckIn <= 0) return null;
  if (gender === "female" && !hipCm) return null;

  let bodyFatPercent: number;

  if (gender === "male") {
    bodyFatPercent =
      86.01 * Math.log10(waistIn - neckIn) -
      70.041 * Math.log10(heightIn) +
      36.76;
  } else {
    bodyFatPercent =
      163.205 * Math.log10(waistIn + hipIn - neckIn) -
      97.684 * Math.log10(heightIn) -
      78.387;
  }

  const clampedPercent = Math.max(0, Math.round(bodyFatPercent * 10) / 10);
  const fatMassKg =
    Math.round((weightKg * clampedPercent) / 100 * 10) / 10;
  const leanMassKg = Math.round((weightKg - fatMassKg) * 10) / 10;

  return {
    bodyFatPercent: clampedPercent,
    category: getBodyFatCategory(clampedPercent, gender),
    fatMassKg,
    leanMassKg,
  };
}
