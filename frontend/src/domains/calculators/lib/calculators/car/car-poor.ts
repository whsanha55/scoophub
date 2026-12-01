import type { CarPoorInput, CarPoorResult } from "@/domains/calculators/lib/data/car/types";

// PMT: calculate monthly payment for a loan
// P * r(1+r)^n / ((1+r)^n - 1)
function pmt(principal: number, annualRate: number, months: number): number {
  if (annualRate === 0) return Math.round(principal / months);
  const r = annualRate / 100 / 12;
  const factor = Math.pow(1 + r, months);
  return Math.round(principal * r * factor / (factor - 1));
}

export function calculateCarPoor(input: CarPoorInput): CarPoorResult {
  const vehiclePriceWon = input.vehiclePrice * 10000;
  const monthlyLoanPayment = pmt(vehiclePriceWon, input.loanRate, input.loanMonths);
  const monthlyMaintenanceWon = input.monthlyMaintenance * 10000;
  const monthlyCarCost = monthlyLoanPayment + monthlyMaintenanceWon;
  const monthlyIncomeWon = input.monthlyIncome * 10000;
  const incomeRatio = (monthlyCarCost / monthlyIncomeWon) * 100;

  let riskLevel: CarPoorResult["riskLevel"];
  if (incomeRatio < 20) riskLevel = "safe";
  else if (incomeRatio < 30) riskLevel = "caution";
  else if (incomeRatio < 40) riskLevel = "danger";
  else riskLevel = "car_poor";

  // Recommended max price: target 20% of income for total car cost
  const targetMonthlyLoan = monthlyIncomeWon * 0.2 - monthlyMaintenanceWon;
  let recommendedMaxPrice: number;
  if (targetMonthlyLoan <= 0) {
    recommendedMaxPrice = 0;
  } else if (input.loanRate === 0) {
    recommendedMaxPrice = Math.round(targetMonthlyLoan * input.loanMonths / 10000);
  } else {
    const r = input.loanRate / 100 / 12;
    const factor = Math.pow(1 + r, input.loanMonths);
    recommendedMaxPrice = Math.round(targetMonthlyLoan * (factor - 1) / (r * factor) / 10000);
  }

  return {
    monthlyLoanPayment,
    monthlyCarCost,
    incomeRatio,
    riskLevel,
    recommendedMaxPrice,
  };
}
