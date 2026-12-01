import { calculateInheritanceGiftTax, GIFT_DEDUCTIONS, type DonorRelation } from "@/domains/calculators/lib/data/tax/inheritance-gift-tax";

export interface GiftTaxInput {
  giftAmount: number;            // gift property value
  relation: DonorRelation;       // donor-donee relationship
  isMarriage: boolean;           // marriage gift additional deduction
  isBirth: boolean;              // birth gift additional deduction
  previousGifts: number;         // previous gifts from same donor in 10 years
  isGenerationSkipping: boolean;
  isMinorOver20B: boolean;
}

export interface GiftTaxResult {
  giftAmount: number;
  previousGifts: number;
  totalGiftable: number;         // aggregated taxable amount
  deduction: number;             // gift property deduction
  marriageBirthDeduction: number;
  totalDeduction: number;
  taxBase: number;
  calculatedTax: number;
  generationSkippingSurcharge: number;
  previousTaxPaid: number;       // simplified: 0
  filingDeduction: number;
  finalTax: number;
  effectiveRate: number;
}

export function calculateGiftTax(input: GiftTaxInput): GiftTaxResult {
  const {
    giftAmount,
    relation,
    isMarriage,
    isBirth,
    previousGifts,
    isGenerationSkipping,
    isMinorOver20B,
  } = input;

  // Step 1: aggregated taxable amount
  const totalGiftable = giftAmount + previousGifts;

  // Step 2: deductions
  const deduction = GIFT_DEDUCTIONS[relation];

  // Marriage/birth additional deduction (각 1억, 직계존속→자녀만 적용)
  // 근거: 상속세 및 증여세법 제53조의2
  const MARRIAGE_BIRTH_DEDUCTION = 100_000_000;
  let marriageBirthDeduction = 0;
  const isDirectDescendant = relation === "adultChild" || relation === "minorChild";
  if (isDirectDescendant && isMarriage) {
    marriageBirthDeduction += MARRIAGE_BIRTH_DEDUCTION;
  }
  if (isDirectDescendant && isBirth) {
    marriageBirthDeduction += MARRIAGE_BIRTH_DEDUCTION;
  }

  const totalDeduction = deduction + marriageBirthDeduction;

  // Step 3: tax base
  const taxBase = Math.max(totalGiftable - totalDeduction, 0);

  // Step 4: calculated tax
  const calculatedTax = calculateInheritanceGiftTax(taxBase);

  // Step 5: generation-skipping surcharge
  let generationSkippingSurcharge = 0;
  if (isGenerationSkipping) {
    const surchargeRate = isMinorOver20B ? 0.40 : 0.30;
    generationSkippingSurcharge = Math.round(calculatedTax * surchargeRate);
  }

  // Step 6: previous tax paid (simplified as 0)
  const previousTaxPaid = 0;

  // Step 7: filing deduction 3%
  const beforeDeduction = calculatedTax + generationSkippingSurcharge - previousTaxPaid;
  const filingDeduction = Math.round(beforeDeduction * 0.03);

  // Step 8: final tax
  const finalTax = Math.max(beforeDeduction - filingDeduction, 0);

  // Effective rate based on gift amount (not including previous gifts)
  const effectiveRate = giftAmount > 0
    ? Math.round((finalTax / giftAmount) * 1000) / 10
    : 0;

  return {
    giftAmount,
    previousGifts,
    totalGiftable,
    deduction,
    marriageBirthDeduction,
    totalDeduction,
    taxBase,
    calculatedTax,
    generationSkippingSurcharge,
    previousTaxPaid,
    filingDeduction,
    finalTax,
    effectiveRate,
  };
}
