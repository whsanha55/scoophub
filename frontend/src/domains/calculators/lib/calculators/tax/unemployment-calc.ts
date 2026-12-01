import {
  UNEMPLOYMENT_BENEFITS,
  BENEFIT_DAYS,
  getServicePeriod,
  type AgeGroup,
  type ServicePeriod,
} from "@/domains/calculators/lib/data/tax/unemployment-benefits";

export interface UnemploymentInput {
  separationDate: string; // YYYY-MM-DD
  birthDate: string; // YYYY-MM-DD
  isDisabled: boolean;
  insuranceYears: number; // years of employment insurance
  threeMonthWages: number; // total wages for last 3 months (won)
  dailyWorkHours: number; // contractual daily work hours (default 8)
}

export interface UnemploymentResult {
  avgDailyWage: number;
  dailyBenefit: number; // after cap/floor
  rawDailyBenefit: number; // before cap/floor
  appliedCap: "max" | "min" | "none";
  ageGroup: AgeGroup;
  servicePeriod: ServicePeriod;
  benefitDays: number;
  totalBenefit: number;
  monthlyBenefit: number; // x30
  dailyMax: number;
  dailyMin: number;
}

function getAge(birthDate: string, referenceDate: string): number {
  const birth = new Date(birthDate);
  const ref = new Date(referenceDate);
  let age = ref.getFullYear() - birth.getFullYear();
  const monthDiff = ref.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && ref.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}

function getBenefitYear(separationDate: string): 2025 | 2026 {
  const year = new Date(separationDate).getFullYear();
  return year <= 2025 ? 2025 : 2026;
}

export function calculateUnemployment(
  input: UnemploymentInput
): UnemploymentResult {
  const {
    separationDate,
    birthDate,
    isDisabled,
    insuranceYears,
    threeMonthWages,
    dailyWorkHours,
  } = input;

  const benefitYear = getBenefitYear(separationDate);
  const { dailyMax, dailyMin: dailyMinFull } =
    UNEMPLOYMENT_BENEFITS[benefitYear];

  // Adjust floor for part-time (< 8h)
  const dailyMin = Math.round((dailyMinFull / 8) * Math.min(dailyWorkHours, 8));

  // Age at separation date
  const age = getAge(birthDate, separationDate);
  const ageGroup: AgeGroup =
    age >= 50 || isDisabled ? "over50OrDisabled" : "under50";

  // Service period bracket
  const servicePeriod = getServicePeriod(insuranceYears);

  // Benefit days
  const benefitDays = BENEFIT_DAYS[servicePeriod][ageGroup];

  // Average daily wage = 3-month wages / 91 days (approximation for 3 months)
  const avgDailyWage = Math.round(threeMonthWages / 91);

  // Raw daily benefit = 60% of average daily wage
  const rawDailyBenefit = Math.round(avgDailyWage * 0.6);

  // Apply cap/floor
  let dailyBenefit: number;
  let appliedCap: "max" | "min" | "none";

  if (rawDailyBenefit > dailyMax) {
    dailyBenefit = dailyMax;
    appliedCap = "max";
  } else if (rawDailyBenefit < dailyMin) {
    dailyBenefit = dailyMin;
    appliedCap = "min";
  } else {
    dailyBenefit = rawDailyBenefit;
    appliedCap = "none";
  }

  const totalBenefit = dailyBenefit * benefitDays;
  const monthlyBenefit = dailyBenefit * 30;

  return {
    avgDailyWage,
    dailyBenefit,
    rawDailyBenefit,
    appliedCap,
    ageGroup,
    servicePeriod,
    benefitDays,
    totalBenefit,
    monthlyBenefit,
    dailyMax,
    dailyMin,
  };
}
