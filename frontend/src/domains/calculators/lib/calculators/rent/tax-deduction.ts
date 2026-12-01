import { RATES } from "@/domains/calculators/lib/data/rent/rates";

export interface TaxDeductionInput {
  annualIncome: number; // 만원
  monthlyRent: number;
  housingType: "apartment" | "officetel" | "multi" | "detached"; // TODO: 업무용 오피스텔 공제 불가 로직 추가 필요
  exclusiveArea: number; // ㎡
  isHomeless: boolean;
  isHouseholder: boolean; // TODO: 2025년 세대주 요건 완화 반영 (현재 무주택 조건만 검증)
}

export interface EligibilityCheck {
  label: string;
  passed: boolean;
  detail: string;
}

export interface TaxDeductionResult {
  eligible: boolean;
  checks: EligibilityCheck[];
  deductionRate: number;
  annualDeductionBase: number;
  annualRefund: number;
  monthlyEquivalent: number;
}

export function calculateTaxDeduction(
  input: TaxDeductionInput
): TaxDeductionResult {
  const checks: EligibilityCheck[] = [
    {
      label: "총급여",
      passed: input.annualIncome <= RATES.taxDeduction.maxIncome,
      detail:
        input.annualIncome <= RATES.taxDeduction.maxIncome
          ? `${input.annualIncome.toLocaleString()}만원 (기준: ${RATES.taxDeduction.maxIncome.toLocaleString()}만원 이하)`
          : `${input.annualIncome.toLocaleString()}만원 (기준 초과)`,
    },
    {
      label: "무주택",
      passed: input.isHomeless,
      detail: input.isHomeless ? "무주택자" : "유주택자 (공제 불가)",
    },
    {
      label: "전용면적",
      passed: input.exclusiveArea <= 85,
      detail:
        input.exclusiveArea <= 85
          ? `${input.exclusiveArea}㎡ (기준: 85㎡ 이하)`
          : `${input.exclusiveArea}㎡ (기준 초과)`,
    },
  ];

  const eligible = checks.every((c) => c.passed);

  const deductionRate =
    input.annualIncome <= RATES.taxDeduction.incomeThreshold
      ? RATES.taxDeduction.highRate
      : RATES.taxDeduction.lowRate;

  if (!eligible) {
    return {
      eligible,
      checks,
      deductionRate,
      annualDeductionBase: 0,
      annualRefund: 0,
      monthlyEquivalent: 0,
    };
  }

  const annualRent = input.monthlyRent * 12;
  const annualDeductionBase = Math.min(
    annualRent,
    RATES.taxDeduction.maxDeductionBase
  );
  const annualRefund = annualDeductionBase * deductionRate;
  const monthlyEquivalent = annualRefund / 12;

  return {
    eligible,
    checks,
    deductionRate,
    annualDeductionBase,
    annualRefund,
    monthlyEquivalent,
  };
}
