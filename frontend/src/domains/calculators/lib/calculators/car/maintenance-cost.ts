import type { MaintenanceCostInput, MaintenanceCostResult } from "@/domains/calculators/lib/data/car/types";
import { calculateCarTax } from "@/domains/calculators/lib/calculators/car/car-tax";

export function calculateMaintenanceCost(input: MaintenanceCostInput): MaintenanceCostResult {
  // Fuel cost
  const fuelMonthly = Math.round((input.monthlyDistance / input.fuelEfficiency) * input.fuelPrice);
  const fuelAnnual = fuelMonthly * 12;

  // Car tax (use car-tax module)
  const currentYear = 2026;
  const registrationYear = currentYear - input.vehicleAge;
  const carTaxResult = calculateCarTax(
    {
      vehicleType: input.vehicleType,
      displacement: input.displacement,
      registrationYear,
      purpose: input.purpose,
    },
    currentYear
  );
  const carTaxAnnual = carTaxResult.totalAnnual;
  const carTaxMonthly = Math.round(carTaxAnnual / 12);

  // Insurance (manwon -> won)
  const insuranceAnnual = input.annualInsurance * 10000;
  const insuranceMonthly = Math.round(insuranceAnnual / 12);

  // Repair (manwon -> won)
  const repairAnnual = input.annualRepair * 10000;
  const repairMonthly = Math.round(repairAnnual / 12);

  // Parking (manwon -> won)
  const parkingMonthly = input.monthlyParking * 10000;
  const parkingAnnual = parkingMonthly * 12;

  const totalMonthly = fuelMonthly + carTaxMonthly + insuranceMonthly + repairMonthly + parkingMonthly;
  const totalAnnual = totalMonthly * 12;

  return {
    fuel: { monthly: fuelMonthly, annual: fuelAnnual },
    carTax: { monthly: carTaxMonthly, annual: carTaxAnnual },
    insurance: { monthly: insuranceMonthly, annual: insuranceAnnual },
    repair: { monthly: repairMonthly, annual: repairAnnual },
    parking: { monthly: parkingMonthly, annual: parkingAnnual },
    totalMonthly,
    totalAnnual,
  };
}
