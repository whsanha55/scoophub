import type { BodyFatCategory, BodyFatRangeInfo, Gender } from "@/domains/calculators/lib/data/health/types";

/**
 * Body fat percentage ranges by gender
 * Source: American Council on Exercise (ACE) | Surveyed: 2026-03-21
 */
export const BODY_FAT_RANGES_MALE: BodyFatRangeInfo[] = [
  { min: 2, max: 6, category: "essential", label: "필수 지방" },
  { min: 6, max: 14, category: "athlete", label: "운동선수" },
  { min: 14, max: 18, category: "fitness", label: "피트니스" },
  { min: 18, max: 25, category: "average", label: "표준" },
  { min: 25, max: 100, category: "obese", label: "비만" },
];

export const BODY_FAT_RANGES_FEMALE: BodyFatRangeInfo[] = [
  { min: 10, max: 14, category: "essential", label: "필수 지방" },
  { min: 14, max: 21, category: "athlete", label: "운동선수" },
  { min: 21, max: 25, category: "fitness", label: "피트니스" },
  { min: 25, max: 32, category: "average", label: "표준" },
  { min: 32, max: 100, category: "obese", label: "비만" },
];

export function getBodyFatRanges(gender: Gender): BodyFatRangeInfo[] {
  return gender === "male" ? BODY_FAT_RANGES_MALE : BODY_FAT_RANGES_FEMALE;
}

export function getBodyFatCategory(
  percent: number,
  gender: Gender
): BodyFatCategory {
  const ranges = getBodyFatRanges(gender);
  const range = ranges.find((r) => percent >= r.min && percent < r.max);
  if (!range) {
    // below minimum -> essential, above max -> obese
    if (percent < ranges[0].min) return "essential";
    return "obese";
  }
  return range.category;
}

export function getBodyFatLabel(category: BodyFatCategory): string {
  const labels: Record<BodyFatCategory, string> = {
    essential: "필수 지방",
    athlete: "운동선수",
    fitness: "피트니스",
    average: "표준",
    obese: "비만",
  };
  return labels[category];
}

export const lastUpdated = "2026-03-21";
