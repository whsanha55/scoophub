import { INSURANCE_RATES_2026 } from "@/domains/calculators/lib/data/tax/insurance-rates";
import { estimateMonthlyIncomeTax } from "@/domains/calculators/lib/data/tax/simplified-tax-table";

export interface BonusTaxInput {
  monthlySalary: number;
  bonusAmount: number;
  dependents: number;
  nonTaxAllowance: number;
}

interface InsuranceBreakdown {
  pension: number;
  health: number;
  longTermCare: number;
  employment: number;
  total: number;
}

export interface BonusTaxResult {
  // Monthly regular
  monthlyIncomeTax: number;
  monthlyLocalTax: number;
  monthlyInsurance: InsuranceBreakdown;
  normalNetPay: number;
  // Bonus
  bonusIncomeTax: number;
  bonusLocalTax: number;
  bonusInsurance: InsuranceBreakdown;
  bonusDeductions: number;
  netBonus: number;
  deductionRate: number;
  // Combined month
  bonusMonthNetPay: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function calculateInsurance(salary: number): InsuranceBreakdown {
  const ins = INSURANCE_RATES_2026;
  const pensionBase = clamp(salary, ins.nationalPension.lowerLimit, ins.nationalPension.upperLimit);
  const pension = Math.round(pensionBase * ins.nationalPension.employee);
  const health = Math.round(salary * ins.healthInsurance.employee);
  const longTermCare = Math.round(health * ins.longTermCare.rateOfHealth);
  const employment = Math.round(salary * ins.employmentInsurance.employee);
  return {
    pension,
    health,
    longTermCare,
    employment,
    total: pension + health + longTermCare + employment,
  };
}

export function calculateBonusTax(input: BonusTaxInput): BonusTaxResult {
  const { monthlySalary, bonusAmount, dependents, nonTaxAllowance } = input;

  if (bonusAmount <= 0) {
    const monthlyTax = estimateMonthlyIncomeTax(monthlySalary - nonTaxAllowance, dependents);
    const monthlyLocal = Math.round(monthlyTax * 0.10);
    const monthlyIns = calculateInsurance(monthlySalary);
    const normalNetPay = monthlySalary - monthlyTax - monthlyLocal - monthlyIns.total;
    return {
      monthlyIncomeTax: monthlyTax,
      monthlyLocalTax: monthlyLocal,
      monthlyInsurance: monthlyIns,
      normalNetPay,
      bonusIncomeTax: 0,
      bonusLocalTax: 0,
      bonusInsurance: { pension: 0, health: 0, longTermCare: 0, employment: 0, total: 0 },
      bonusDeductions: 0,
      netBonus: 0,
      deductionRate: 0,
      bonusMonthNetPay: normalNetPay,
    };
  }

  // Step 1: Monthly income tax
  const taxableMonthly = monthlySalary - nonTaxAllowance;
  const monthlyIncomeTax = estimateMonthlyIncomeTax(taxableMonthly, dependents);
  const monthlyLocalTax = Math.round(monthlyIncomeTax * 0.10);

  // Step 2: Monthly 4 insurance
  const monthlyInsurance = calculateInsurance(monthlySalary);

  // Step 3: Bonus income tax (combined method)
  const combinedMonthly = taxableMonthly + bonusAmount;
  const combinedTax = estimateMonthlyIncomeTax(combinedMonthly, dependents);
  const bonusIncomeTax = Math.max(combinedTax - monthlyIncomeTax, 0);
  const bonusLocalTax = Math.round(bonusIncomeTax * 0.10);

  // Step 4: Bonus insurance
  const totalMonthly = monthlySalary + bonusAmount;
  const ins = INSURANCE_RATES_2026;

  const totalPensionBase = clamp(totalMonthly, ins.nationalPension.lowerLimit, ins.nationalPension.upperLimit);
  const totalPension = Math.round(totalPensionBase * ins.nationalPension.employee);
  const bonusPension = Math.max(totalPension - monthlyInsurance.pension, 0);

  const bonusHealth = Math.round(bonusAmount * ins.healthInsurance.employee);
  const bonusLTC = Math.round(bonusHealth * ins.longTermCare.rateOfHealth);
  const bonusEmployment = Math.round(bonusAmount * ins.employmentInsurance.employee);

  const bonusInsurance: InsuranceBreakdown = {
    pension: bonusPension,
    health: bonusHealth,
    longTermCare: bonusLTC,
    employment: bonusEmployment,
    total: bonusPension + bonusHealth + bonusLTC + bonusEmployment,
  };

  // Step 5: Net bonus
  const bonusDeductions = bonusIncomeTax + bonusLocalTax + bonusInsurance.total;
  const netBonus = bonusAmount - bonusDeductions;
  const deductionRate = Math.round((bonusDeductions / bonusAmount) * 1000) / 10;

  // Normal month net
  const normalNetPay = monthlySalary - monthlyIncomeTax - monthlyLocalTax - monthlyInsurance.total;
  const bonusMonthNetPay = normalNetPay + netBonus;

  return {
    monthlyIncomeTax,
    monthlyLocalTax,
    monthlyInsurance,
    normalNetPay,
    bonusIncomeTax,
    bonusLocalTax,
    bonusInsurance,
    bonusDeductions,
    netBonus,
    deductionRate,
    bonusMonthNetPay,
  };
}
