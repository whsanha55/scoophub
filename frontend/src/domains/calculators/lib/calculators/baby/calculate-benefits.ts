import { GOVERNMENT_BENEFITS } from "@/domains/calculators/lib/data/baby/government-benefits";
import { findLocalBenefit, getRegionType } from "@/domains/calculators/lib/data/baby/local-benefits";
import { calculateLeaveResult } from "@/domains/calculators/lib/calculators/baby/calculate-leave";
import type { BenefitDetail } from "@/domains/calculators/lib/data/baby/types";

export interface BenefitInput {
  sido: string;
  sigungu: string;
  childOrder: "first" | "second" | "thirdOrMore";
  isDualIncome: boolean;
  salary1: number; // 만원
  salary2: number; // 만원
  leaveType: "self" | "spouse" | "both" | "none";
  leaveDuration1?: number; // months (default 12)
  leaveDuration2?: number; // months (default 6)
}

export interface BenefitOutput {
  parentalAllowance: number;
  childAllowance: number;
  firstMeetVoucher: number;
  localBenefit: number;
  leavePay: number;
  total: number;
  details: BenefitDetail[];
}

// Calculate parental allowance (부모급여)
export function calculateParentalAllowance(): { total: number; age0Total: number; age1Total: number } {
  const { age0MonthlyAmount, age1MonthlyAmount, durationMonths } = GOVERNMENT_BENEFITS.parentalAllowance;
  const age0Total = age0MonthlyAmount * durationMonths;
  const age1Total = age1MonthlyAmount * durationMonths;
  return { total: age0Total + age1Total, age0Total, age1Total };
}

// Calculate child allowance (아동수당)
export function calculateChildAllowance(sido: string, sigungu?: string): { monthlyAmount: number; totalMonths: number; total: number } {
  const { baseMonthlyAmount, regionalBonus, maxAgeMonths } = GOVERNMENT_BENEFITS.childAllowance;
  const regionType = getRegionType(sido, sigungu);
  const bonus = regionalBonus[regionType];
  const monthlyAmount = baseMonthlyAmount + bonus;
  return { monthlyAmount, totalMonths: maxAgeMonths, total: monthlyAmount * maxAgeMonths };
}

// Calculate first meet voucher (첫만남이용권)
export function calculateFirstMeetVoucher(childOrder: "first" | "second" | "thirdOrMore"): number {
  return childOrder === "first"
    ? GOVERNMENT_BENEFITS.firstMeetVoucher.firstChild
    : GOVERNMENT_BENEFITS.firstMeetVoucher.secondOrMore;
}

// Calculate local benefit (지자체 출산지원금)
export function calculateLocalBenefit(sido: string, sigungu: string, childOrder: "first" | "second" | "thirdOrMore"): number {
  const benefit = findLocalBenefit(sido, sigungu);
  if (!benefit) return 0;

  switch (childOrder) {
    case "first": return benefit.firstChild;
    case "second": return benefit.secondChild;
    case "thirdOrMore": return benefit.thirdOrMore;
  }
}

// Total benefits calculation
export function calculateTotalBenefits(input: BenefitInput): BenefitOutput {
  const details: BenefitDetail[] = [];

  // 1. Parental allowance
  const pa = calculateParentalAllowance();
  details.push({
    name: "부모급여",
    amount: pa.total,
    period: "0~1세 (24개월)",
    description: `0세 월 ${GOVERNMENT_BENEFITS.parentalAllowance.age0MonthlyAmount}만원, 1세 월 ${GOVERNMENT_BENEFITS.parentalAllowance.age1MonthlyAmount}만원`,
  });

  // 2. Child allowance
  const ca = calculateChildAllowance(input.sido, input.sigungu);
  details.push({
    name: "아동수당",
    amount: ca.total,
    period: `만 9세까지 (${ca.totalMonths}개월)`,
    description: `월 ${ca.monthlyAmount}만원`,
  });

  // 3. First meet voucher
  const fmv = calculateFirstMeetVoucher(input.childOrder);
  details.push({
    name: "첫만남이용권",
    amount: fmv,
    period: "출생 시 1회",
    description: input.childOrder === "first" ? "첫째 200만원" : "둘째 이상 300만원",
  });

  // 4. Local benefit
  const lb = calculateLocalBenefit(input.sido, input.sigungu, input.childOrder);
  if (lb > 0) {
    details.push({
      name: "지자체 출산지원금",
      amount: lb,
      period: "출생 시",
      description: `${input.sigungu} 기준`,
    });
  }

  // 5. Leave pay
  let leavePay = 0;
  if (input.leaveType !== "none") {
    const leaveResult = calculateLeaveResult({
      salary: input.salary1,
      leaveDuration: input.leaveDuration1 ?? 12,
      spouseLeave: input.leaveType === "both" || input.leaveType === "spouse",
      spouseSalary: input.salary2,
      spouseLeaveDuration: input.leaveDuration2 ?? 6,
      childAgeMonths: 0, // newborn
    });

    // Use 6+6 if eligible, otherwise standard
    leavePay = leaveResult.isEligibleForSixPlusSix
      ? leaveResult.sixPlusSixTotal
      : leaveResult.standardTotal;

    details.push({
      name: "육아휴직 급여",
      amount: leavePay,
      period: `${input.leaveDuration1 ?? 12}개월`,
      description: leaveResult.isEligibleForSixPlusSix ? "6+6 적용" : "일반 급여",
    });
  }

  const total = pa.total + ca.total + fmv + lb + leavePay;

  return {
    parentalAllowance: pa.total,
    childAllowance: ca.total,
    firstMeetVoucher: fmv,
    localBenefit: lb,
    leavePay,
    total,
    details,
  };
}
