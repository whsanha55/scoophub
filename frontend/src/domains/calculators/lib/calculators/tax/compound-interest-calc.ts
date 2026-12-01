import {
  INTEREST_TAX_RATES,
  COMPOUND_PERIODS_PER_YEAR,
  type InterestTaxType,
  type CompoundFrequency,
} from "@/domains/calculators/lib/data/tax/interest-tax-data";

export interface CompoundInterestInput {
  principal: number; // 초기 원금 (원)
  monthlyDeposit: number; // 월 적립액 (원)
  annualRate: number; // 연이율 (%, 예: 3.5)
  months: number; // 기간 (개월)
  compoundFrequency: CompoundFrequency; // 복리 주기
  taxType: InterestTaxType; // 과세 유형
  inflationRate?: number; // 인플레이션율 (%, 선택)
}

export interface CompoundInterestResult {
  // 핵심 결과
  totalDeposit: number; // 총 납입액
  totalInterestBeforeTax: number; // 세전 이자
  tax: number; // 세금
  totalInterestAfterTax: number; // 세후 이자
  finalAmount: number; // 최종 수령액 (원금 + 세후이자)
  effectiveRate: number; // 실질 수익률 (%)

  // 단리 비교
  simpleInterestTotal: number; // 단리 시 세후 이자
  compoundAdvantage: number; // 복리 이점 (복리이자 - 단리이자)

  // 인플레이션 반영 (입력된 경우)
  realFinalAmount?: number; // 실질 가치
  realEffectiveRate?: number; // 실질 수익률

  // 월별 내역 (차트용)
  monthlyBreakdown: {
    month: number;
    deposit: number;
    interest: number;
    balance: number;
  }[];
}

export function calculateCompoundInterest(
  input: CompoundInterestInput
): CompoundInterestResult {
  const {
    principal,
    monthlyDeposit,
    annualRate,
    months,
    compoundFrequency,
    taxType,
    inflationRate,
  } = input;

  const n = COMPOUND_PERIODS_PER_YEAR[compoundFrequency];
  const ratePerPeriod = annualRate / 100 / n;
  const monthsPerPeriod = 12 / n;

  // Total deposit
  const totalDeposit = principal + monthlyDeposit * months;

  // Build monthly breakdown via simulation
  const monthlyBreakdown: CompoundInterestResult["monthlyBreakdown"] = [];
  let balance = principal;
  let cumulativeDeposit = principal;
  let cumulativeInterest = 0;

  for (let m = 1; m <= months; m++) {
    // Add monthly deposit at the start of the month
    balance += monthlyDeposit;
    cumulativeDeposit += monthlyDeposit;

    // Apply compound interest at end of each compounding period
    if (m % monthsPerPeriod === 0) {
      const interest = Math.round(balance * ratePerPeriod);
      balance += interest;
      cumulativeInterest += interest;
    }

    monthlyBreakdown.push({
      month: m,
      deposit: cumulativeDeposit,
      interest: cumulativeInterest,
      balance: Math.round(balance),
    });
  }

  const totalInterestBeforeTax = Math.round(balance - totalDeposit);
  const taxRate = INTEREST_TAX_RATES[taxType];
  const tax = Math.round(totalInterestBeforeTax * taxRate);
  const totalInterestAfterTax = totalInterestBeforeTax - tax;
  const finalAmount = totalDeposit + totalInterestAfterTax;

  // Effective rate
  const years = months / 12;
  const effectiveRate =
    totalDeposit > 0
      ? Math.round((totalInterestAfterTax / totalDeposit) * 100 * 100) / 100
      : 0;

  // Simple interest calculation (average balance method)
  // For principal: full duration
  // For monthly deposits: average duration is roughly months/2
  const simpleInterestBeforeTax = Math.round(
    principal * (annualRate / 100) * (months / 12) +
      monthlyDeposit * (annualRate / 100) * ((months + 1) / 2 / 12)
  );
  const simpleInterestTax = Math.round(simpleInterestBeforeTax * taxRate);
  const simpleInterestTotal = simpleInterestBeforeTax - simpleInterestTax;
  const compoundAdvantage = totalInterestAfterTax - simpleInterestTotal;

  // Inflation adjustment
  let realFinalAmount: number | undefined;
  let realEffectiveRate: number | undefined;
  if (inflationRate !== undefined && inflationRate > 0) {
    realFinalAmount = Math.round(
      finalAmount / Math.pow(1 + inflationRate / 100, years)
    );
    realEffectiveRate =
      totalDeposit > 0
        ? Math.round(
            ((realFinalAmount - totalDeposit) / totalDeposit) * 100 * 100
          ) / 100
        : 0;
  }

  return {
    totalDeposit,
    totalInterestBeforeTax,
    tax,
    totalInterestAfterTax,
    finalAmount,
    effectiveRate,
    simpleInterestTotal,
    compoundAdvantage,
    realFinalAmount,
    realEffectiveRate,
    monthlyBreakdown,
  };
}
