import type { ActivityLevel, ActivityLevelInfo } from "@/domains/calculators/lib/data/health/types";

/**
 * Physical activity level multipliers for TDEE calculation
 */
export const ACTIVITY_LEVELS: ActivityLevelInfo[] = [
  {
    key: "sedentary",
    label: "비활동적",
    description: "사무직, 운동 거의 안 함",
    factor: 1.2,
  },
  {
    key: "lightly_active",
    label: "가벼운 활동",
    description: "주 1~3회 가벼운 운동",
    factor: 1.375,
  },
  {
    key: "moderately_active",
    label: "보통 활동",
    description: "주 3~5회 운동",
    factor: 1.55,
  },
  {
    key: "active",
    label: "활발한 활동",
    description: "주 6~7회 운동",
    factor: 1.725,
  },
  {
    key: "very_active",
    label: "매우 활발",
    description: "하루 2회 운동 또는 육체노동",
    factor: 1.9,
  },
];

export function getActivityFactor(level: ActivityLevel): number {
  const info = ACTIVITY_LEVELS.find((a) => a.key === level);
  return info?.factor ?? 1.55;
}

export function getActivityLabel(level: ActivityLevel): string {
  const info = ACTIVITY_LEVELS.find((a) => a.key === level);
  return info?.label ?? "보통 활동";
}

export const lastUpdated = "2026-03-21";
