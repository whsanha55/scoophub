import type { PurchaseCostInput, PurchaseCostResult } from "@/domains/calculators/lib/data/car/types";
import {
  ACQUISITION_TAX_RATES,
  BOND_PURCHASE_RATES,
  BOND_LOSS_RATE,
  PLATE_FEE,
  DISCOUNT_LIMITS,
} from "@/domains/calculators/lib/data/car/constants";

function getBondRate(region: PurchaseCostInput["region"], displacement: number): number {
  const brackets = BOND_PURCHASE_RATES[region];
  for (const bracket of brackets) {
    if (displacement <= bracket.maxCc) {
      return bracket.rate;
    }
  }
  return brackets[brackets.length - 1].rate;
}

function calculateDiscount(
  baseTax: number,
  vehicleType: PurchaseCostInput["vehicleType"],
  discounts: PurchaseCostInput["discounts"]
): { amount: number; description: string } {
  // Priority 1: disabled / veteran -> full exemption
  if (discounts.includes("disabled") || discounts.includes("veteran")) {
    const label = discounts.includes("disabled") ? "장애인" : "국가유공자";
    return { amount: baseTax, description: `${label} 취득세 전액 면제` };
  }

  // For compact and EV, automatic discount (no user selection needed)
  // But if multi-child is also selected, use the more favorable one

  let autoDiscount = 0;
  let autoDesc = "";

  // Compact: min(baseTax, 750,000) exemption
  if (vehicleType === "compact") {
    autoDiscount = Math.min(baseTax, DISCOUNT_LIMITS.compact);
    autoDesc = `경차 취득세 감면 (최대 ${(DISCOUNT_LIMITS.compact / 10000).toFixed(0)}만원)`;
  }

  // EV: min(baseTax, 1,400,000) exemption
  if (vehicleType === "ev") {
    autoDiscount = Math.min(baseTax, DISCOUNT_LIMITS.ev);
    autoDesc = `전기차 취득세 감면 (최대 ${(DISCOUNT_LIMITS.ev / 10000).toFixed(0)}만원, 2026.12.31까지)`;
  }

  // Multi-child discounts
  let childDiscount = 0;
  let childDesc = "";

  if (discounts.includes("multi_child_3")) {
    // 6-seat or less: 1,400,000 / 7-seat+: 2,000,000
    // We assume 6-seat or less (most common)
    childDiscount = Math.min(baseTax, DISCOUNT_LIMITS.multi_child_3_6seat);
    childDesc = `다자녀(3+) 취득세 감면 (최대 ${(DISCOUNT_LIMITS.multi_child_3_6seat / 10000).toFixed(0)}만원)`;
  } else if (discounts.includes("multi_child_2")) {
    // 50% discount, max 700,000
    childDiscount = Math.min(baseTax * 0.5, DISCOUNT_LIMITS.multi_child_2);
    childDesc = `다자녀(2) 취득세 50% 감면 (최대 ${(DISCOUNT_LIMITS.multi_child_2 / 10000).toFixed(0)}만원)`;
  }

  // Use the more favorable discount (multi-child + EV: pick one)
  if (childDiscount > autoDiscount) {
    return { amount: childDiscount, description: childDesc };
  }
  if (autoDiscount > 0) {
    return { amount: autoDiscount, description: autoDesc };
  }

  return { amount: 0, description: "" };
}

export function calculatePurchaseCost(input: PurchaseCostInput): PurchaseCostResult {
  const vehiclePriceWon = input.price * 10000;
  const taxRate = ACQUISITION_TAX_RATES[input.vehicleType];
  const baseTax = Math.round(vehiclePriceWon * taxRate);

  const { amount: discountAmount, description: discountDescription } =
    calculateDiscount(baseTax, input.vehicleType, input.discounts);

  const acquisitionTax = Math.max(0, baseTax - discountAmount);

  const bondRate = getBondRate(input.region, input.displacement);
  const bondGrossAmount = Math.round(vehiclePriceWon * bondRate);
  const bondCost = Math.round(bondGrossAmount * BOND_LOSS_RATE);

  const totalCost = vehiclePriceWon + acquisitionTax + bondCost + PLATE_FEE;

  return {
    vehiclePrice: vehiclePriceWon,
    acquisitionTax,
    acquisitionTaxBeforeDiscount: baseTax,
    bondCost,
    bondGrossAmount,
    plateFee: PLATE_FEE,
    totalCost,
    discountAmount,
    discountDescription,
  };
}
