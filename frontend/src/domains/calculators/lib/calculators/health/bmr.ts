import type { BasicInput, BmrResult } from "@/domains/calculators/lib/data/health/types";

/**
 * Calculate Basal Metabolic Rate using two formulas
 *
 * Mifflin-St Jeor (1990, recommended):
 *   Male:   10 * weight + 6.25 * height - 5 * age + 5
 *   Female: 10 * weight + 6.25 * height - 5 * age - 161
 *
 * Source: Mifflin MD, St Jeor ST, et al. Am J Clin Nutr. 1990;51(2):241-7
 *
 * Harris-Benedict (1984 revised):
 *   Male:   13.397 * weight + 4.799 * height - 5.677 * age + 88.362
 *   Female: 9.247 * weight + 3.098 * height - 4.330 * age + 447.593
 *
 * Source: Roza AM, Shizgal HM. Am J Clin Nutr. 1984;40(1):168-82
 */
export function calculateBmr(input: BasicInput): BmrResult {
  const { gender, age, heightCm, weightKg } = input;

  let mifflinStJeor: number;
  let harrisBenedict: number;

  if (gender === "male") {
    mifflinStJeor = 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
    harrisBenedict =
      13.397 * weightKg + 4.799 * heightCm - 5.677 * age + 88.362;
  } else {
    mifflinStJeor = 10 * weightKg + 6.25 * heightCm - 5 * age - 161;
    harrisBenedict =
      9.247 * weightKg + 3.098 * heightCm - 4.330 * age + 447.593;
  }

  return {
    mifflinStJeor: Math.round(mifflinStJeor),
    harrisBenedict: Math.round(harrisBenedict),
  };
}
