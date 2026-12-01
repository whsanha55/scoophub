import { RATES } from "@/domains/calculators/lib/data/rent/rates";

export interface ConversionInput {
  direction: "jeonse-to-wolse" | "wolse-to-jeonse";
  jeonseDeposit: number; // 만원
  wolseDeposit: number;
  monthlyRent: number;
  conversionRate: number; // %
}

export interface ConversionResult {
  legalMaxRate: number;
  calculatedValue: number; // rent or jeonse deposit
  exceedsLegalLimit: boolean;
  legalValue: number; // value using legal max rate
  excessAmount: number;
}

export function calculateConversion(
  input: ConversionInput
): ConversionResult {
  const legalMaxRate = RATES.baseRate + 2;

  if (input.direction === "jeonse-to-wolse") {
    const depositDiff = input.jeonseDeposit - input.wolseDeposit;
    const calculatedRent =
      (depositDiff * (input.conversionRate / 100)) / 12;
    const legalRent = (depositDiff * (legalMaxRate / 100)) / 12;

    return {
      legalMaxRate,
      calculatedValue: Math.round(calculatedRent * 100) / 100,
      exceedsLegalLimit: input.conversionRate > legalMaxRate,
      legalValue: Math.round(legalRent * 100) / 100,
      excessAmount:
        input.conversionRate > legalMaxRate
          ? Math.round((calculatedRent - legalRent) * 100) / 100
          : 0,
    };
  } else {
    // wolse-to-jeonse
    const calculatedJeonse =
      input.wolseDeposit +
      (input.monthlyRent * 12) / (input.conversionRate / 100);
    const legalJeonse =
      input.wolseDeposit +
      (input.monthlyRent * 12) / (legalMaxRate / 100);

    return {
      legalMaxRate,
      calculatedValue: Math.round(calculatedJeonse),
      exceedsLegalLimit: input.conversionRate > legalMaxRate,
      legalValue: Math.round(legalJeonse),
      excessAmount:
        input.conversionRate > legalMaxRate
          ? Math.round(calculatedJeonse - legalJeonse)
          : 0,
    };
  }
}
