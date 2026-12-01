import type { MacroPresetConfig } from "@/domains/calculators/lib/data/health/types";

/**
 * Macronutrient distribution presets
 */
export const MACRO_PRESETS: MacroPresetConfig[] = [
  {
    key: "balanced",
    label: "일반 균형",
    description: "탄수화물 중심 균형 식단",
    carbPercent: 50,
    proteinPercent: 25,
    fatPercent: 25,
  },
  {
    key: "high_protein",
    label: "고단백",
    description: "근육 성장/유지용",
    carbPercent: 40,
    proteinPercent: 35,
    fatPercent: 25,
  },
  {
    key: "low_carb",
    label: "저탄수화물",
    description: "탄수화물 줄인 식단",
    carbPercent: 25,
    proteinPercent: 35,
    fatPercent: 40,
  },
  {
    key: "keto",
    label: "키토",
    description: "극저탄고지 키토제닉",
    carbPercent: 5,
    proteinPercent: 25,
    fatPercent: 70,
  },
];

export function getMacroPreset(key: string): MacroPresetConfig | undefined {
  return MACRO_PRESETS.find((p) => p.key === key);
}

export const lastUpdated = "2026-03-21";
