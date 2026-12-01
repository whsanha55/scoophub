import type { MacroGrams, MacroPreset } from "@/domains/calculators/lib/data/health/types";
import { MACRO_PRESETS } from "@/domains/calculators/lib/data/health/macro-presets";

/**
 * Calculate macronutrient distribution
 *
 * Carbs: 4 kcal/g
 * Protein: 4 kcal/g
 * Fat: 9 kcal/g
 */
export function calculateMacros(
  targetKcal: number,
  preset: MacroPreset
): MacroGrams {
  const config = MACRO_PRESETS.find((p) => p.key === preset);
  if (!config) {
    // fallback to balanced
    return calculateMacros(targetKcal, "balanced");
  }

  const carbKcal = Math.round((targetKcal * config.carbPercent) / 100);
  const proteinKcal = Math.round(
    (targetKcal * config.proteinPercent) / 100
  );
  const fatKcal = Math.round((targetKcal * config.fatPercent) / 100);

  return {
    carbGrams: Math.round(carbKcal / 4),
    proteinGrams: Math.round(proteinKcal / 4),
    fatGrams: Math.round(fatKcal / 9),
    carbKcal,
    proteinKcal,
    fatKcal,
  };
}
