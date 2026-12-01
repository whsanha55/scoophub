import type { CarTaxInput, CarTaxResult, PrepaymentOption } from "@/domains/calculators/lib/data/car/types";
import {
  CAR_TAX_RATES,
  EV_CAR_TAX_BASE,
  EDUCATION_TAX_RATE,
  getAgeDiscountRate,
  PREPAYMENT_DISCOUNT_RATES,
} from "@/domains/calculators/lib/data/car/constants";

function getCcRate(displacement: number, purpose: CarTaxInput["purpose"]): number {
  const rates = CAR_TAX_RATES[purpose];
  for (const bracket of rates) {
    if (displacement <= bracket.maxCc) {
      return bracket.rate;
    }
  }
  return rates[rates.length - 1].rate;
}

export function calculateCarTax(input: CarTaxInput, currentYear: number = 2026): CarTaxResult {
  // EV: fixed tax, no age discount
  if (input.vehicleType === "ev") {
    const baseTax = EV_CAR_TAX_BASE;
    const educationTax = Math.round(baseTax * EDUCATION_TAX_RATE);
    const totalAnnual = baseTax + educationTax;

    const prepayments: PrepaymentOption[] = PREPAYMENT_DISCOUNT_RATES.map((p) => ({
      month: p.month,
      discountRate: p.rate,
      discountAmount: Math.round(totalAnnual * p.rate),
      payAmount: Math.round(totalAnnual * (1 - p.rate)),
    }));

    return {
      baseTax,
      ageDiscountRate: 0,
      ageDiscountAmount: 0,
      adjustedTax: baseTax,
      educationTax,
      totalAnnual,
      prepayments,
    };
  }

  const ccRate = getCcRate(input.displacement, input.purpose);
  const baseTax = input.displacement * ccRate;

  const vehicleAge = currentYear - input.registrationYear;
  const ageDiscountRate = getAgeDiscountRate(vehicleAge);
  const ageDiscountAmount = Math.round(baseTax * ageDiscountRate);
  const adjustedTax = baseTax - ageDiscountAmount;

  const educationTax = Math.round(adjustedTax * EDUCATION_TAX_RATE);
  const totalAnnual = adjustedTax + educationTax;

  const prepayments: PrepaymentOption[] = PREPAYMENT_DISCOUNT_RATES.map((p) => ({
    month: p.month,
    discountRate: p.rate,
    discountAmount: Math.round(totalAnnual * p.rate),
    payAmount: Math.round(totalAnnual * (1 - p.rate)),
  }));

  return {
    baseTax,
    ageDiscountRate,
    ageDiscountAmount,
    adjustedTax,
    educationTax,
    totalAnnual,
    prepayments,
  };
}
