import { RATES } from "@/domains/calculators/lib/data/rent/rates";

export interface ContractRenewalInput {
  currentType: "jeonse" | "wolse" | "semi";
  currentDeposit: number; // 만원
  currentRent: number; // 만원/월
  requestedDeposit: number;
  requestedRent: number;
}

export interface ContractRenewalResult {
  maxDeposit: number;
  maxRent: number;
  depositExcess: number;
  rentExcess: number;
  depositExceeds: boolean;
  rentExceeds: boolean;
  // Converted deposit check (for type changes)
  currentConverted: number;
  requestedConverted: number;
  convertedExceeds: boolean;
  convertedExcess: number;
  savingsFromRenewal: number; // 2-year savings by using renewal right
}

export function calculateContractRenewal(
  input: ContractRenewalInput
): ContractRenewalResult {
  const maxDeposit = input.currentDeposit * 1.05;
  const maxRent = input.currentRent * 1.05;

  const depositExcess = Math.max(0, input.requestedDeposit - maxDeposit);
  const rentExcess = Math.max(0, input.requestedRent - maxRent);

  // Converted deposit (환산보증금) for mixed-type changes
  const convRate = RATES.legalConversionRate / 100;
  const currentConverted =
    input.currentDeposit + (input.currentRent * 12) / convRate;
  const requestedConverted =
    input.requestedDeposit + (input.requestedRent * 12) / convRate;
  const convertedExceeds = requestedConverted > currentConverted * 1.05;
  const convertedExcess = convertedExceeds
    ? Math.round(requestedConverted - currentConverted * 1.05)
    : 0;

  // Savings from renewal
  const depositSaving = Math.max(
    0,
    input.requestedDeposit - maxDeposit
  );
  const rentSaving = Math.max(0, input.requestedRent - maxRent);
  const savingsFromRenewal = depositSaving + rentSaving * 24; // 2-year

  return {
    maxDeposit: Math.round(maxDeposit),
    maxRent: Math.round(maxRent * 100) / 100,
    depositExcess: Math.round(depositExcess),
    rentExcess: Math.round(rentExcess * 100) / 100,
    depositExceeds: depositExcess > 0,
    rentExceeds: rentExcess > 0,
    currentConverted: Math.round(currentConverted),
    requestedConverted: Math.round(requestedConverted),
    convertedExceeds,
    convertedExcess,
    savingsFromRenewal: Math.round(savingsFromRenewal),
  };
}
