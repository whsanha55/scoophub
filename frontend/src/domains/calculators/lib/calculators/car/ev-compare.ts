import type { EvCompareInput, EvCompareResult } from "@/domains/calculators/lib/data/car/types";
import { calculateCarTax } from "@/domains/calculators/lib/calculators/car/car-tax";
import { DEFAULT_INSURANCE, getDefaultRepair } from "@/domains/calculators/lib/data/car/constants";

export function calculateEvCompare(input: EvCompareInput): EvCompareResult {
  const annualDistance = input.monthlyDistance * 12;

  // ICE annual costs
  const iceFuel = Math.round((annualDistance / input.ice.efficiency) * input.fuelPrice);
  const iceCarTax = calculateCarTax({
    vehicleType: "passenger",
    displacement: input.ice.displacement,
    registrationYear: 2026,
    purpose: "non_business",
  }, 2026).totalAnnual;
  const iceInsurance = DEFAULT_INSURANCE["30s"] * 10000;
  const iceRepair = getDefaultRepair(1, false) * 10000;
  const iceAnnualMaintenance = iceFuel + iceCarTax + iceInsurance + iceRepair;

  // EV annual costs
  const evCharging = Math.round((annualDistance / input.ev.efficiency) * input.electricityPrice);
  const evCarTax = 130000; // EV fixed: 100,000 + 30,000 education
  const evInsurance = DEFAULT_INSURANCE["30s"] * 10000;
  const evRepair = getDefaultRepair(1, true) * 10000;
  const evAnnualMaintenance = evCharging + evCarTax + evInsurance + evRepair;

  const annualSaving = iceAnnualMaintenance - evAnnualMaintenance;

  // Cumulative comparison
  const icePriceWon = input.ice.price * 10000;
  const evPriceWon = input.ev.price * 10000;
  const yearlyComparison: EvCompareResult["yearlyComparison"] = [];

  for (let year = 1; year <= input.years; year++) {
    yearlyComparison.push({
      year,
      iceCumulative: icePriceWon + iceAnnualMaintenance * year,
      evCumulative: evPriceWon + evAnnualMaintenance * year,
    });
  }

  // Break-even
  let breakEvenYear: number | null = null;
  const priceDiff = evPriceWon - icePriceWon;
  if (annualSaving > 0 && priceDiff > 0) {
    breakEvenYear = Math.ceil(priceDiff / annualSaving);
  } else if (priceDiff <= 0) {
    // EV is cheaper to buy AND to maintain
    breakEvenYear = 0;
  }

  return {
    iceAnnualMaintenance,
    evAnnualMaintenance,
    annualSaving,
    breakEvenYear,
    yearlyComparison,
  };
}
