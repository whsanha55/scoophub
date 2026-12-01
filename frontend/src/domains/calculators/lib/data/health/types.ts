// === Common Input ===
export type Gender = "male" | "female";

export interface BasicInput {
  gender: Gender;
  age: number; // 10~120
  heightCm: number; // 100~250
  weightKg: number; // 20~300
}

export interface TdeeInput extends BasicInput {
  activityLevel: ActivityLevel;
}

export type ActivityLevel =
  | "sedentary" // 1.2
  | "lightly_active" // 1.375
  | "moderately_active" // 1.55
  | "active" // 1.725
  | "very_active"; // 1.9

// === BMI ===
export type BmiCategoryKR =
  | "underweight" // < 18.5
  | "normal" // 18.5 ~ 22.9
  | "overweight" // 23 ~ 24.9
  | "obese1" // 25 ~ 29.9
  | "obese2" // 30 ~ 34.9
  | "obese3"; // >= 35

export type BmiCategoryWHO =
  | "underweight" // < 18.5
  | "normal" // 18.5 ~ 24.9
  | "overweight" // 25 ~ 29.9
  | "obese1" // 30 ~ 34.9
  | "obese2" // 35 ~ 39.9
  | "obese3"; // >= 40

export interface BmiResult {
  bmi: number;
  categoryKR: BmiCategoryKR;
  categoryWHO: BmiCategoryWHO;
  standardWeightBmi22: number;
  standardWeightBroca: number;
  weightDiff: number;
}

// === BMR/TDEE ===
export interface BmrResult {
  mifflinStJeor: number;
  harrisBenedict: number;
}

export type DietGoal =
  | "lose_fast"
  | "lose_slow"
  | "maintain"
  | "gain_slow"
  | "gain_fast";

export interface GoalCalories {
  lose_fast: number;
  lose_slow: number;
  maintain: number;
  gain_slow: number;
  gain_fast: number;
}

export interface TdeeResult {
  bmr: BmrResult;
  tdee: number;
  tdeeByActivity: Record<ActivityLevel, number>;
  goalCalories: GoalCalories;
}

// === Macro ===
export type MacroPreset = "balanced" | "high_protein" | "low_carb" | "keto";

export interface MacroGrams {
  carbGrams: number;
  proteinGrams: number;
  fatGrams: number;
  carbKcal: number;
  proteinKcal: number;
  fatKcal: number;
}

export interface MacroPresetConfig {
  key: MacroPreset;
  label: string;
  description: string;
  carbPercent: number;
  proteinPercent: number;
  fatPercent: number;
}

// === Body Fat ===
export type BodyFatCategory =
  | "essential"
  | "athlete"
  | "fitness"
  | "average"
  | "obese";

export interface BodyFatResult {
  bodyFatPercent: number;
  category: BodyFatCategory;
  fatMassKg: number;
  leanMassKg: number;
}

export interface NavyInput {
  gender: Gender;
  heightCm: number;
  neckCm: number;
  waistCm: number;
  hipCm?: number; // required for female
}

// === Waist (P1) ===
export interface WaistResult {
  isAbdominalObesity: boolean;
  whr?: number;
  whrRisk?: string;
  whtr: number;
  whtrRisk: string;
}

// === UI helpers ===
export interface BmiRangeInfo {
  min: number;
  max: number;
  category: BmiCategoryKR;
  label: string;
  color: string;
  healthRisk: string;
}

export interface BodyFatRangeInfo {
  min: number;
  max: number;
  category: BodyFatCategory;
  label: string;
}

export interface ActivityLevelInfo {
  key: ActivityLevel;
  label: string;
  description: string;
  factor: number;
}
