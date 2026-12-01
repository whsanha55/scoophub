import type {
  TdeeInput,
  TdeeResult,
  ActivityLevel,
  GoalCalories,
  Gender,
} from "@/domains/calculators/lib/data/health/types";
import { calculateBmr } from "@/domains/calculators/lib/calculators/health/bmr";
import { ACTIVITY_LEVELS } from "@/domains/calculators/lib/data/health/activity-levels";

/**
 * Calculate Total Daily Energy Expenditure
 * TDEE = BMR(Mifflin-St Jeor) * activityFactor
 */
export function calculateTdee(input: TdeeInput): TdeeResult {
  const bmr = calculateBmr(input);
  const factor =
    ACTIVITY_LEVELS.find((a) => a.key === input.activityLevel)?.factor ?? 1.55;
  const tdee = Math.round(bmr.mifflinStJeor * factor);

  // TDEE by all activity levels
  const tdeeByActivity = {} as Record<ActivityLevel, number>;
  for (const level of ACTIVITY_LEVELS) {
    tdeeByActivity[level.key] = Math.round(bmr.mifflinStJeor * level.factor);
  }

  const goalCalories = calculateGoalCalories(tdee, input.gender);

  return { bmr, tdee, tdeeByActivity, goalCalories };
}

/**
 * Calculate goal-based daily calories
 * Min floor: male 1500, female 1200
 */
export function calculateGoalCalories(
  tdee: number,
  gender: Gender
): GoalCalories {
  const minFloor = gender === "male" ? 1500 : 1200;

  return {
    lose_fast: Math.max(minFloor, tdee - 500),
    lose_slow: Math.max(minFloor, tdee - 250),
    maintain: tdee,
    gain_slow: tdee + 250,
    gain_fast: tdee + 500,
  };
}
