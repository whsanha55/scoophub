import { INSURANCE_RATES_2026 } from "@/domains/calculators/lib/data/tax/insurance-rates";
import { estimateMonthlyIncomeTax } from "@/domains/calculators/lib/data/tax/simplified-tax-table";

export interface SalaryNetInput {
  /** 연봉 (원 단위) */
  annualSalary: number;
  /** 부양가족 수 (본인 포함) */
  dependents: number;
  /** 월 비과세액 (원 단위, 식대 등) */
  nonTaxAllowance: number;
}

export interface InsuranceBreakdown {
  pension: number;
  health: number;
  longTermCare: number;
  employment: number;
  total: number;
}

export interface SalaryNetResult {
  monthlySalary: number;
  taxableMonthly: number;
  monthlyIncomeTax: number;
  monthlyLocalTax: number;
  monthlyInsurance: InsuranceBreakdown;
  totalDeduction: number;
  monthlyNet: number;
  annualNet: number;
  deductionRate: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

// bonus-tax.ts 산식과 동일 (2026년 4대보험 요율)
function calculateInsurance(salary: number): InsuranceBreakdown {
  const ins = INSURANCE_RATES_2026;
  const pensionBase = clamp(
    salary,
    ins.nationalPension.lowerLimit,
    ins.nationalPension.upperLimit
  );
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

/**
 * 연봉 → 월/연 실수령액.
 * 근로소득 간편세액(2025 기준, 보간 추정) + 지방소득세(10%) + 4대보험(2026) 공제.
 * 월 할 계산의 근사치 — 연말정산 누진·세액공제 상세는 미반영.
 */
export function calculateSalaryNet(input: SalaryNetInput): SalaryNetResult {
  const { annualSalary, dependents, nonTaxAllowance } = input;

  const monthlySalary = Math.round(annualSalary / 12);
  const taxableMonthly = Math.max(monthlySalary - nonTaxAllowance, 0);
  const monthlyIncomeTax = estimateMonthlyIncomeTax(
    taxableMonthly,
    Math.max(dependents, 1)
  );
  const monthlyLocalTax = Math.round(monthlyIncomeTax * 0.1);
  const monthlyInsurance = calculateInsurance(monthlySalary);

  const totalDeduction =
    monthlyIncomeTax + monthlyLocalTax + monthlyInsurance.total;
  const monthlyNet = monthlySalary - totalDeduction;
  const annualNet = monthlyNet * 12;
  const deductionRate =
    monthlySalary > 0
      ? Math.round((totalDeduction / monthlySalary) * 1000) / 10
      : 0;

  return {
    monthlySalary,
    taxableMonthly,
    monthlyIncomeTax,
    monthlyLocalTax,
    monthlyInsurance,
    totalDeduction,
    monthlyNet,
    annualNet,
    deductionRate,
  };
}
