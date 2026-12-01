import { calculateInheritanceGiftTax } from "@/domains/calculators/lib/data/tax/inheritance-gift-tax";

export interface InheritanceTaxInput {
  totalAssets: number;           // total inherited assets
  debts: number;                 // debts
  funeralCosts: number;          // funeral costs
  hasSpouse: boolean;            // spouse exists
  spouseInheritance: number;     // amount inherited by spouse
  numChildren: number;           // number of children
  useItemizedDeduction: boolean; // itemized vs lump-sum deduction
  isGenerationSkipping: boolean; // generation-skipping transfer
  isMinorOver20B: boolean;       // minor + over 2B => 40% surcharge
}

export interface InheritanceTaxResult {
  grossEstate: number;
  deductions: number;
  taxableAmount: number;         // gross estate - debts - funeral costs
  totalDeduction: number;        // basic+personal or lump-sum + spouse
  taxBase: number;
  calculatedTax: number;
  generationSkippingSurcharge: number;
  filingDeduction: number;       // 3% filing deduction
  finalTax: number;
  effectiveRate: number;
}

export function calculateInheritanceTax(input: InheritanceTaxInput): InheritanceTaxResult {
  const {
    totalAssets,
    debts,
    funeralCosts,
    hasSpouse,
    spouseInheritance,
    numChildren,
    useItemizedDeduction,
    isGenerationSkipping,
    isMinorOver20B,
  } = input;

  // Step 1: taxable amount
  const taxableAmount = Math.max(totalAssets - debts - funeralCosts, 0);

  // Step 2: deductions
  const BASIC_DEDUCTION = 200_000_000; // 2억
  const CHILD_DEDUCTION = 50_000_000;  // 5000만 per child
  const LUMP_SUM = 500_000_000;        // 일괄공제 5억

  const itemizedDeduction = BASIC_DEDUCTION + CHILD_DEDUCTION * numChildren;
  const personalDeduction = useItemizedDeduction
    ? itemizedDeduction
    : Math.max(itemizedDeduction, LUMP_SUM);

  // Spouse deduction: min 5억, max 30억, capped by spouseInheritance
  let spouseDeduction = 0;
  if (hasSpouse) {
    const MIN_SPOUSE = 500_000_000;
    const MAX_SPOUSE = 3_000_000_000;
    spouseDeduction = Math.min(Math.max(spouseInheritance, MIN_SPOUSE), MAX_SPOUSE);
    // Cannot exceed taxable amount
    spouseDeduction = Math.min(spouseDeduction, taxableAmount);
  }

  const totalDeduction = personalDeduction + spouseDeduction;

  // Step 3: tax base
  const taxBase = Math.max(taxableAmount - totalDeduction, 0);

  // Step 4: calculated tax
  const calculatedTax = calculateInheritanceGiftTax(taxBase);

  // Step 5: generation-skipping surcharge (30% or 40% for minor over 2B)
  let generationSkippingSurcharge = 0;
  if (isGenerationSkipping) {
    const surchargeRate = isMinorOver20B ? 0.40 : 0.30;
    generationSkippingSurcharge = Math.round(calculatedTax * surchargeRate);
  }

  // Step 6: filing deduction 3%
  const beforeDeduction = calculatedTax + generationSkippingSurcharge;
  const filingDeduction = Math.round(beforeDeduction * 0.03);

  // Step 7: final tax
  const finalTax = Math.max(beforeDeduction - filingDeduction, 0);

  // Effective rate
  const effectiveRate = taxableAmount > 0
    ? Math.round((finalTax / taxableAmount) * 1000) / 10
    : 0;

  return {
    grossEstate: totalAssets,
    deductions: debts + funeralCosts,
    taxableAmount,
    totalDeduction,
    taxBase,
    calculatedTax,
    generationSkippingSurcharge,
    filingDeduction,
    finalTax,
    effectiveRate,
  };
}
