import { GUARANTEE_INSURERS, type GuaranteeInsurer } from "@/domains/calculators/lib/data/rent/rates";

export interface GuaranteeInsuranceInput {
  guaranteeAmount: number; // 만원
  guaranteePeriodYears: 1 | 2;
}

export interface InsurerResult {
  insurer: GuaranteeInsurer;
  annualFee: number;
  totalFee: number;
  monthlyEquivalent: number;
}

export function calculateGuaranteeInsurance(
  input: GuaranteeInsuranceInput
): InsurerResult[] {
  return GUARANTEE_INSURERS.map((insurer) => {
    const annualFee = input.guaranteeAmount * (insurer.defaultRate / 100);
    const totalFee = annualFee * input.guaranteePeriodYears;
    const monthlyEquivalent =
      totalFee / (input.guaranteePeriodYears * 12);

    return {
      insurer,
      annualFee: Math.round(annualFee * 10) / 10,
      totalFee: Math.round(totalFee * 10) / 10,
      monthlyEquivalent: Math.round(monthlyEquivalent * 10) / 10,
    };
  });
}
