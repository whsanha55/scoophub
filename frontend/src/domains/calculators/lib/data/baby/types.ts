// Government benefits
export interface GovernmentBenefits {
  lastUpdated: string;
  year: number;
  parentalAllowance: {
    age0MonthlyAmount: number;
    age1MonthlyAmount: number;
    durationMonths: number;
  };
  childAllowance: {
    baseMonthlyAmount: number;
    regionalBonus: {
      metropolitan: number;
      nonMetropolitan: number;
      depopulationPreferred: number;
      depopulationSpecial: number;
    };
    maxAgeMonths: number;
  };
  firstMeetVoucher: {
    firstChild: number;
    secondOrMore: number;
  };
}

// Parental leave rates
export interface ParentalLeaveRates {
  lastUpdated: string;
  year: number;
  standard: {
    periods: Array<{
      fromMonth: number;
      toMonth: number;
      rate: number;
      upperLimit: number;
      lowerLimit: number;
    }>;
  };
  sixPlusSix: {
    maxChildAgeMonths: number;
    periods: Array<{
      month: number;
      upperLimit: number;
    }>;
  };
}

// Local benefits
export interface LocalBenefit {
  regionCode: string;
  sido: string;
  sigungu: string;
  firstChild: number;
  secondChild: number;
  thirdOrMore: number;
  year: number;
  source: string;
}

// Childcare costs (P1)
export interface ChildcareCost {
  ageGroup: string;
  categories: {
    food: number;
    clothing: number;
    medical: number;
    education: number;
    childcare: number;
    etc: number;
  };
  monthlyTotal: number;
  year: number;
}

// Calculator input
export interface CalculatorInput {
  region: {
    sido: string;
    sigungu: string;
  };
  existingChildren: number;
  childOrder: "first" | "second" | "thirdOrMore";
  isDualIncome: boolean;
  salary1: number;
  salary2: number;
  leaveType: "self" | "spouse" | "both" | "none";
}

// Calculator result
export interface BenefitResult {
  parentalAllowance: number;
  childAllowance: number;
  firstMeetVoucher: number;
  localBenefit: number;
  leavePay: number;
  total: number;
  details: BenefitDetail[];
}

export interface BenefitDetail {
  name: string;
  amount: number;
  period: string;
  description: string;
}

// Parental leave calculator input
export interface LeaveCalculatorInput {
  salary: number;
  leaveDuration: number;
  spouseLeave: boolean;
  spouseSalary: number;
  spouseLeaveDuration: number;
  childAgeMonths: number;
}

// Parental leave calculator result
export interface LeaveResult {
  standardMonthly: number[];
  standardTotal: number;
  sixPlusSixMonthly: number[];
  sixPlusSixTotal: number;
  difference: number;
  isEligibleForSixPlusSix: boolean;
}
