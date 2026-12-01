import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

// node:22 does not read tsconfig paths, so map the `@/` alias to src/ for the calculator modules
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url);
      return nextResolve(pathToFileURL(target.pathname).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { formatNumber, formatManwon } = await import(
  "../src/domains/calculators/lib/rent-utils.ts"
);
const { calculateContractRenewal } = await import(
  "../src/domains/calculators/lib/calculators/rent/contract-renewal.ts"
);
const { calculateConversion } = await import(
  "../src/domains/calculators/lib/calculators/rent/conversion-rate.ts"
);
const { calculateGuaranteeInsurance } = await import(
  "../src/domains/calculators/lib/calculators/rent/guarantee-insurance.ts"
);
const { calculateJeonseLoan, compareLoanTypes } = await import(
  "../src/domains/calculators/lib/calculators/rent/jeonse-loan.ts"
);
const { calculateLoanLimit } = await import(
  "../src/domains/calculators/lib/calculators/rent/loan-limit.ts"
);
const { calculateTaxDeduction } = await import(
  "../src/domains/calculators/lib/calculators/rent/tax-deduction.ts"
);
const {
  calculateJeonseCost,
  calculateWolseCost,
  compareJeonseVsWolse,
  calculateBreakEvenRent,
  generateSimulationData,
} = await import("../src/domains/calculators/lib/calculators/rent/comparison.ts");
const { calculateJeonseVsBuy } = await import(
  "../src/domains/calculators/lib/calculators/rent/jeonse-vs-buy.ts"
);

function approx(actual, expected, tolerance = 1e-6) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${actual} ≉ ${expected} (tolerance ${tolerance})`
  );
}

function isMonotonic(values, direction) {
  for (let i = 1; i < values.length; i++) {
    if (direction === "non-decreasing" ? values[i] < values[i - 1] : values[i] > values[i - 1]) {
      return false;
    }
  }
  return true;
}

// ─── rent-utils ───

test("formatNumber는 천 단위 쉼표와 소수점을 ko-KR 형식으로 표시한다", () => {
  assert.equal(formatNumber(1234567), "1,234,567");
  assert.equal(formatNumber(0), "0");
  assert.equal(formatNumber(1234.5), "1,234.5");
  assert.equal(formatNumber(-1234.5), "-1,234.5");
});

test("formatManwon은 1억 이상을 억/만원으로 나누고 미만은 만원 단위로 반올림한다", () => {
  assert.equal(formatManwon(5000), "5,000만원");
  assert.equal(formatManwon(999.9), "1,000만원");
  assert.equal(formatManwon(10000), "1억원");
  assert.equal(formatManwon(15000), "1억 5,000만원");
  assert.equal(formatManwon(25000), "2억 5,000만원");
  // 만원 미만 나머지는 반올림하지 않고 그대로 표시한다
  assert.equal(formatManwon(12345.6), "1억 2,345.6만원");
});

// ─── contract-renewal ───

test("계약갱신: 보증금 5% 상한을 초과하면 초과분과 환산보증금 초과를 알려준다", () => {
  const result = calculateContractRenewal({
    currentType: "jeonse",
    currentDeposit: 30000,
    currentRent: 0,
    requestedDeposit: 32000,
    requestedRent: 0,
  });
  assert.equal(result.maxDeposit, 31500);
  assert.equal(result.maxRent, 0);
  assert.equal(result.depositExceeds, true);
  assert.equal(result.depositExcess, 500);
  assert.equal(result.rentExceeds, false);
  assert.equal(result.currentConverted, 30000);
  assert.equal(result.requestedConverted, 32000);
  assert.equal(result.convertedExceeds, true);
  assert.equal(result.convertedExcess, 500);
  assert.equal(result.savingsFromRenewal, 500);
});

test("계약갱신: 5% 이내 요구는 적정 범위로 판정한다", () => {
  const result = calculateContractRenewal({
    currentType: "jeonse",
    currentDeposit: 30000,
    currentRent: 0,
    requestedDeposit: 31000,
    requestedRent: 0,
  });
  assert.equal(result.maxDeposit, 31500);
  assert.equal(result.depositExceeds, false);
  assert.equal(result.depositExcess, 0);
  assert.equal(result.convertedExceeds, false);
  assert.equal(result.convertedExcess, 0);
  assert.equal(result.savingsFromRenewal, 0);
});

test("계약갱신: 월세는 법정 전환율(4.5%)로 환산보증금을 계산하고 월세 절약액은 24개월치로 합산한다", () => {
  const result = calculateContractRenewal({
    currentType: "wolse",
    currentDeposit: 10000,
    currentRent: 50,
    requestedDeposit: 11000,
    requestedRent: 60,
  });
  assert.equal(result.maxDeposit, 10500);
  assert.equal(result.maxRent, 52.5);
  assert.equal(result.depositExcess, 500);
  assert.equal(result.rentExcess, 7.5);
  // 10000 + 50 × 12 / 0.045 = 23333.33…
  assert.equal(result.currentConverted, 23333);
  // 11000 + 60 × 12 / 0.045 = 27000
  assert.equal(result.requestedConverted, 27000);
  assert.equal(result.convertedExceeds, true);
  assert.equal(result.convertedExcess, 2500);
  // 500 + 7.5 × 24 = 680
  assert.equal(result.savingsFromRenewal, 680);
});

// ─── conversion-rate ───

test("전환율: 전세→월세는 보증금 차액 × 전환율 / 12로 적정 월세를 구한다", () => {
  const result = calculateConversion({
    direction: "jeonse-to-wolse",
    jeonseDeposit: 30000,
    wolseDeposit: 10000,
    monthlyRent: 0,
    conversionRate: 4.5,
  });
  assert.equal(result.legalMaxRate, 4.5);
  assert.equal(result.calculatedValue, 75);
  assert.equal(result.legalValue, 75);
  assert.equal(result.exceedsLegalLimit, false);
  assert.equal(result.excessAmount, 0);
});

test("전환율: 법정 상한(기준금리 + 2%)을 넘으면 초과 여부와 초과분을 표시한다", () => {
  const six = calculateConversion({
    direction: "jeonse-to-wolse",
    jeonseDeposit: 30000,
    wolseDeposit: 10000,
    monthlyRent: 0,
    conversionRate: 6,
  });
  assert.equal(six.exceedsLegalLimit, true);
  assert.equal(six.calculatedValue, 100);
  assert.equal(six.legalValue, 75);
  assert.equal(six.excessAmount, 25);

  const fiveHalf = calculateConversion({
    direction: "jeonse-to-wolse",
    jeonseDeposit: 30000,
    wolseDeposit: 10000,
    monthlyRent: 0,
    conversionRate: 5.5,
  });
  assert.equal(fiveHalf.calculatedValue, 91.67);
  assert.equal(fiveHalf.excessAmount, 16.67);
});

test("전환율: 월세→전세는 보증금 + 월세 × 12 / 전환율로 필요 전세보증금을 구한다", () => {
  const legal = calculateConversion({
    direction: "wolse-to-jeonse",
    jeonseDeposit: 0,
    wolseDeposit: 10000,
    monthlyRent: 60,
    conversionRate: 4.5,
  });
  assert.equal(legal.calculatedValue, 26000);
  assert.equal(legal.legalValue, 26000);
  assert.equal(legal.exceedsLegalLimit, false);

  // 전환율이 높을수록 필요 전세보증금은 줄어든다
  const above = calculateConversion({
    direction: "wolse-to-jeonse",
    jeonseDeposit: 0,
    wolseDeposit: 10000,
    monthlyRent: 60,
    conversionRate: 6,
  });
  assert.equal(above.exceedsLegalLimit, true);
  assert.equal(above.calculatedValue, 22000);
  assert.equal(above.legalValue, 26000);
  assert.ok(above.calculatedValue < above.legalValue);
});

test("전환율: 같은 입력에서 전환율이 높을수록 월세는 커지고 전세보증금은 작아진다", () => {
  const rents = [3, 4.5, 6, 7.5].map((conversionRate) =>
    calculateConversion({
      direction: "jeonse-to-wolse",
      jeonseDeposit: 30000,
      wolseDeposit: 10000,
      monthlyRent: 0,
      conversionRate,
    }).calculatedValue
  );
  assert.ok(isMonotonic(rents, "non-decreasing"));
  assert.ok(rents[0] < rents[3]);

  const deposits = [3, 4.5, 6, 7.5].map((conversionRate) =>
    calculateConversion({
      direction: "wolse-to-jeonse",
      jeonseDeposit: 0,
      wolseDeposit: 10000,
      monthlyRent: 60,
      conversionRate,
    }).calculatedValue
  );
  assert.ok(isMonotonic(deposits, "non-increasing"));
  assert.ok(deposits[0] > deposits[3]);
});

// ─── guarantee-insurance ───

test("보증보험: 3사 기본 요율로 연 보증료·총 보증료·월 환산을 계산한다", () => {
  const results = calculateGuaranteeInsurance({ guaranteeAmount: 30000, guaranteePeriodYears: 2 });
  assert.deepEqual(
    results.map((r) => r.insurer.id),
    ["hug", "sgi", "hf"]
  );
  const [hug, sgi, hf] = results;
  assert.equal(hug.annualFee, 38.4);
  assert.equal(hug.totalFee, 76.8);
  assert.equal(hug.monthlyEquivalent, 3.2);
  assert.equal(sgi.annualFee, 58.5);
  assert.equal(sgi.totalFee, 117);
  assert.equal(sgi.monthlyEquivalent, 4.9);
  assert.equal(hf.annualFee, 30);
  assert.equal(hf.totalFee, 60);
  assert.equal(hf.monthlyEquivalent, 2.5);
});

test("보증보험: 보증기간이 1년이면 총 보증료는 연 보증료와 같고 월 환산은 유지된다", () => {
  const oneYear = calculateGuaranteeInsurance({ guaranteeAmount: 30000, guaranteePeriodYears: 1 });
  const twoYear = calculateGuaranteeInsurance({ guaranteeAmount: 30000, guaranteePeriodYears: 2 });
  for (const [i, r] of oneYear.entries()) {
    assert.equal(r.totalFee, r.annualFee);
    approx(r.totalFee * 2, twoYear[i].totalFee);
    assert.equal(r.monthlyEquivalent, twoYear[i].monthlyEquivalent);
  }
});

test("보증보험: 보증금액과 보험료는 비례하며 최저 보험료는 HF다", () => {
  const small = calculateGuaranteeInsurance({ guaranteeAmount: 10000, guaranteePeriodYears: 2 });
  const large = calculateGuaranteeInsurance({ guaranteeAmount: 30000, guaranteePeriodYears: 2 });
  small.forEach((r, i) => {
    assert.ok(r.totalFee > 0);
    approx(large[i].totalFee, r.totalFee * 3);
  });
  const cheapest = large.reduce((a, b) => (b.totalFee < a.totalFee ? b : a));
  assert.equal(cheapest.insurer.id, "hf");
});

// ─── jeonse-loan ───

test("전세대출 이자: 대출금 × 금리 / 12로 월 이자를 구하고 기간을 곱해 총 이자를 구한다", () => {
  const result = calculateJeonseLoan({
    jeonseDeposit: 30000,
    ownCapital: 10000,
    loanType: "general",
    loanRate: 4.0,
    loanPeriodYears: 2,
  });
  assert.equal(result.loanAmount, 20000);
  assert.equal(result.extraCapitalNeeded, 0);
  approx(result.monthlyInterest, 20000 * 0.04 / 12);
  assert.equal(result.totalInterest, 1600);
  assert.equal(result.loanTypeInfo.id, "general");
});

test("전세대출 이자: 유형 한도를 넘는 금액은 대출에서 빼고 추가 자기자본으로 알려준다", () => {
  const result = calculateJeonseLoan({
    jeonseDeposit: 30000,
    ownCapital: 10000,
    loanType: "youth",
    loanRate: 2.5,
    loanPeriodYears: 2,
  });
  assert.equal(result.loanAmount, 12000);
  assert.equal(result.extraCapitalNeeded, 8000);
  assert.equal(result.monthlyInterest, 25);
  assert.equal(result.totalInterest, 600);
});

test("전세대출 이자: 자기자본이 보증금보다 많으면 대출금은 0으로 클램프한다", () => {
  const result = calculateJeonseLoan({
    jeonseDeposit: 20000,
    ownCapital: 30000,
    loanType: "general",
    loanRate: 4.0,
    loanPeriodYears: 2,
  });
  assert.equal(result.loanAmount, 0);
  assert.equal(result.extraCapitalNeeded, 0);
  assert.equal(result.monthlyInterest, 0);
  assert.equal(result.totalInterest, 0);
});

test("전세대출 이자: compareLoanTypes는 3개 유형을 기본 금리로 동시에 비교한다", () => {
  const rows = compareLoanTypes(30000, 10000, 2);
  assert.deepEqual(
    rows.map((r) => r.type.id),
    ["general", "youth", "newlywed"]
  );
  const [general, youth, newlywed] = rows;
  assert.equal(general.loanAmount, 20000);
  assert.equal(general.totalInterest, 1600);
  assert.equal(youth.loanAmount, 12000);
  assert.equal(youth.extraCapitalNeeded, 8000);
  assert.equal(youth.monthlyInterest, 25);
  assert.equal(newlywed.loanAmount, 20000);
  assert.equal(newlywed.monthlyInterest, 35);
  assert.equal(newlywed.totalInterest, 840);
});

// ─── loan-limit ───

const LOAN_LIMIT_BASE = {
  annualIncome: 5000,
  existingMonthlyPayment: 0,
  jeonseDeposit: 30000,
  loanType: "general",
  loanRate: 4.0,
  dsrLimit: 40,
};

test("대출 한도: DSR·유형 한도보다 보증금이 작으면 보증금이 최종 한도다", () => {
  const result = calculateLoanLimit(LOAN_LIMIT_BASE);
  assert.equal(result.maxAnnualPayment, 2000);
  assert.equal(result.availableAnnualPayment, 2000);
  assert.equal(result.maxLoanByDSR, 50000);
  assert.equal(result.maxLoanByType, 50000);
  assert.equal(result.maxLoan, 30000);
  assert.equal(result.actualDSR, 24);
  assert.equal(result.limitingFactor, "deposit");
});

test("대출 한도: 소득이 낮으면 DSR 한도가 제한 요인이고 실질 DSR은 기준과 같다", () => {
  const result = calculateLoanLimit({ ...LOAN_LIMIT_BASE, annualIncome: 3000, dsrLimit: 30 });
  assert.equal(result.maxLoanByDSR, 22500);
  assert.equal(result.maxLoan, 22500);
  assert.equal(result.actualDSR, 30);
  assert.equal(result.limitingFactor, "dsr");
});

test("대출 한도: 청년 유형은 유형 한도(1.2억)가 제한 요인이다", () => {
  const result = calculateLoanLimit({ ...LOAN_LIMIT_BASE, loanType: "youth", loanRate: 2.5 });
  assert.equal(result.maxLoanByDSR, 80000);
  assert.equal(result.maxLoanByType, 12000);
  assert.equal(result.maxLoan, 12000);
  assert.equal(result.actualDSR, 6);
  assert.equal(result.limitingFactor, "type_limit");
});

test("대출 한도: 기존 상환액이 여유를 넘으면 한도는 0이고 실질 DSR만 계산한다", () => {
  const result = calculateLoanLimit({ ...LOAN_LIMIT_BASE, annualIncome: 3000, existingMonthlyPayment: 150 });
  assert.equal(result.availableAnnualPayment, -600);
  assert.equal(result.maxLoan, 0);
  assert.equal(result.actualDSR, 60);
  assert.equal(result.limitingFactor, "dsr");
});

test("대출 한도: DSR 기준과 소득이 커질수록 한도는 줄어들지 않는다", () => {
  const byDsr = [30, 40, 50].map((dsrLimit) => calculateLoanLimit({ ...LOAN_LIMIT_BASE, jeonseDeposit: 100000, dsrLimit }).maxLoan);
  assert.ok(isMonotonic(byDsr, "non-decreasing"));
  assert.deepEqual(byDsr, [37500, 50000, 50000]);

  const byIncome = [3000, 5000, 8000].map((annualIncome) =>
    calculateLoanLimit({ ...LOAN_LIMIT_BASE, jeonseDeposit: 100000, annualIncome }).maxLoan
  );
  assert.ok(isMonotonic(byIncome, "non-decreasing"));
  assert.deepEqual(byIncome, [30000, 50000, 50000]);

  for (const dsrLimit of [30, 40, 50]) {
    const result = calculateLoanLimit({ ...LOAN_LIMIT_BASE, dsrLimit });
    assert.ok(result.maxLoan >= 0);
    assert.ok(result.actualDSR >= 0 && result.actualDSR <= dsrLimit + 1e-9);
  }
});

// ─── tax-deduction ───

const TAX_BASE = {
  annualIncome: 4000,
  monthlyRent: 60,
  housingType: "officetel",
  exclusiveArea: 30,
  isHomeless: true,
  isHouseholder: true,
};

test("월세 세액공제: 소득 5,500만원 이하는 17% 공제율을 적용한다", () => {
  const result = calculateTaxDeduction(TAX_BASE);
  assert.equal(result.eligible, true);
  assert.deepEqual(result.checks.map((c) => c.label), ["총급여", "무주택", "전용면적"]);
  assert.ok(result.checks.every((c) => c.passed));
  assert.equal(result.deductionRate, 0.17);
  assert.equal(result.annualDeductionBase, 720);
  approx(result.annualRefund, 720 * 0.17);
  approx(result.monthlyEquivalent, (720 * 0.17) / 12);
});

test("월세 세액공제: 소득이 5,500만원을 넘으면 15% 공제율을 적용한다", () => {
  const result = calculateTaxDeduction({ ...TAX_BASE, annualIncome: 7000 });
  assert.equal(result.eligible, true);
  assert.equal(result.deductionRate, 0.15);
  assert.equal(result.annualRefund, 108);
  assert.equal(result.monthlyEquivalent, 9);
});

test("월세 세액공제: 연간 공제 대상액은 1,000만원까지만 인정한다", () => {
  const result = calculateTaxDeduction({ ...TAX_BASE, monthlyRent: 100 });
  assert.equal(result.annualDeductionBase, 1000);
  assert.equal(result.annualRefund, 170);
});

test("월세 세액공제: 소득 초과·유주택·85㎡ 초과는 각각 공제 불가로 판정한다", () => {
  const overIncome = calculateTaxDeduction({ ...TAX_BASE, annualIncome: 9000 });
  assert.equal(overIncome.eligible, false);
  assert.equal(overIncome.checks[0].passed, false);
  assert.equal(overIncome.annualRefund, 0);
  assert.equal(overIncome.monthlyEquivalent, 0);

  const homeowner = calculateTaxDeduction({ ...TAX_BASE, isHomeless: false });
  assert.equal(homeowner.eligible, false);
  assert.equal(homeowner.checks[1].passed, false);
  assert.equal(homeowner.annualDeductionBase, 0);

  const big = calculateTaxDeduction({ ...TAX_BASE, exclusiveArea: 100 });
  assert.equal(big.eligible, false);
  assert.equal(big.checks[2].passed, false);
});

test("월세 세액공제: 경계값(8,000만원, 85㎡)은 공제 대상이다", () => {
  const result = calculateTaxDeduction({ ...TAX_BASE, annualIncome: 8000, exclusiveArea: 85 });
  assert.equal(result.eligible, true);
  assert.equal(result.deductionRate, 0.15);
});

// ─── comparison (전세 vs 월세) ───

const JEONSE_COST_INPUT = {
  jeonseDeposit: 30000,
  ownCapital: 10000,
  loanRate: 4.0,
  hasGuaranteeInsurance: true,
  guaranteeInsuranceRate: 0.128,
  contractPeriodYears: 2,
  opportunityCostRate: 3.0,
};

const WOLSE_COST_INPUT = {
  wolseDeposit: 10000,
  monthlyRent: 60,
  hasDepositLoan: false,
  depositLoanRate: 4,
  annualIncome: 0,
  applyTaxDeduction: "auto",
  contractPeriodYears: 2,
  opportunityCostRate: 3.0,
};

const COMPARISON_INPUT = {
  contractPeriodYears: 2,
  annualIncome: 0,
  jeonseDeposit: 30000,
  jeonseOwnCapital: 10000,
  jeonseLoanRate: 4,
  hasGuaranteeInsurance: true,
  guaranteeInsuranceRate: 0.128,
  wolseDeposit: 10000,
  monthlyRent: 60,
  hasWolseDepositLoan: false,
  wolseLoanRate: 4,
  applyTaxDeduction: "auto",
};

test("전세 비용: 이자(대출금 × 금리 × 기간) + 보증보험료 + 자기자본 기회비용", () => {
  const result = calculateJeonseCost(JEONSE_COST_INPUT);
  assert.equal(result.loanAmount, 20000);
  approx(result.monthlyLoanInterest, 20000 * 0.04 / 12);
  assert.equal(result.totalLoanInterest, 1600);
  approx(result.insuranceFee, 30000 * 0.00128 * 2);
  assert.equal(result.opportunityCost, 600);
  approx(result.totalCost, 1600 + 76.8 + 600);
  approx(result.monthlyAvg, result.totalCost / 24);

  const noLoan = calculateJeonseCost({ ...JEONSE_COST_INPUT, ownCapital: 30000, hasGuaranteeInsurance: false });
  assert.equal(noLoan.loanAmount, 0);
  assert.equal(noLoan.totalLoanInterest, 0);
  assert.equal(noLoan.insuranceFee, 0);
  assert.equal(noLoan.totalCost, 1800);
});

test("월세 비용: 월세 총액 + 보증금 대출 이자 + 기회비용 - 세액공제 환급", () => {
  const base = calculateWolseCost(WOLSE_COST_INPUT);
  assert.equal(base.totalRent, 1440);
  assert.equal(base.depositLoanInterest, 0);
  assert.equal(base.opportunityCost, 600);
  assert.equal(base.taxRefund, 0);
  assert.equal(base.totalCost, 2040);
  assert.equal(base.monthlyAvg, 85);

  // 보증금 대출을 쓰면 보증금 전액의 이자가 들고 자기자본 기회비용은 0이 된다
  const withLoan = calculateWolseCost({ ...WOLSE_COST_INPUT, hasDepositLoan: true });
  assert.equal(withLoan.depositLoanInterest, 800);
  assert.equal(withLoan.opportunityCost, 0);
  assert.equal(withLoan.totalCost, 2240);
});

test("월세 비용: 세액공제는 auto면 소득 8,000만원 이하일 때만, 금액은 연 1,000만원 한도", () => {
  const refund = calculateWolseCost({ ...WOLSE_COST_INPUT, applyTaxDeduction: "yes" });
  approx(refund.taxRefund, 720 * 0.17 * 2);
  approx(refund.totalCost, 2040 - 244.8);

  const autoLow = calculateWolseCost({ ...WOLSE_COST_INPUT, annualIncome: 4000 });
  approx(autoLow.taxRefund, 244.8);

  const autoHigh = calculateWolseCost({ ...WOLSE_COST_INPUT, annualIncome: 9000 });
  assert.equal(autoHigh.taxRefund, 0);
  assert.equal(autoHigh.totalCost, 2040);

  // 소득이 기준을 넘어도 강제 적용하면 공제율은 소득 구간(15%)을 따른다
  const forced = calculateWolseCost({ ...WOLSE_COST_INPUT, annualIncome: 9000, applyTaxDeduction: "yes" });
  approx(forced.taxRefund, 720 * 0.15 * 2);

  const capped = calculateWolseCost({ ...WOLSE_COST_INPUT, monthlyRent: 100, applyTaxDeduction: "yes" });
  approx(capped.taxRefund, 1000 * 0.17 * 2);
});

test("전세 vs 월세: 월세 총비용이 낮으면 월세가 유리하고 차이는 월 단위로 환산된다", () => {
  const result = compareJeonseVsWolse(COMPARISON_INPUT);
  approx(result.jeonse.totalCost, 2276.8);
  assert.equal(result.wolse.totalCost, 2040);
  approx(result.diff, 2040 - 2276.8);
  assert.equal(result.advantage, "wolse");
  approx(result.monthlyDiff, Math.abs(result.diff) / 24);
});

test("전세 vs 월세: 월세가 비싸면 전세가 유리하고, 차이가 1만원 미만이면 동일로 판정한다", () => {
  const expensive = compareJeonseVsWolse({ ...COMPARISON_INPUT, monthlyRent: 100 });
  assert.equal(expensive.wolse.totalCost, 3000);
  approx(expensive.diff, 3000 - 2276.8);
  assert.equal(expensive.advantage, "jeonse");

  const equal = compareJeonseVsWolse({
    ...COMPARISON_INPUT,
    jeonseDeposit: 10000,
    hasGuaranteeInsurance: false,
    wolseDeposit: 0,
    monthlyRent: 25,
  });
  assert.equal(equal.jeonse.totalCost, 600);
  assert.equal(equal.wolse.totalCost, 600);
  assert.equal(equal.diff, 0);
  assert.equal(equal.monthlyDiff, 0);
  assert.equal(equal.advantage, "equal");
});

test("전세 vs 월세: 세액공제를 반영하면 월세 총비용은 줄어들고 전세 비용은 그대로다", () => {
  const without = compareJeonseVsWolse(COMPARISON_INPUT);
  const withTax = compareJeonseVsWolse({ ...COMPARISON_INPUT, annualIncome: 4000 });
  assert.equal(withTax.jeonse.totalCost, without.jeonse.totalCost);
  approx(withTax.wolse.totalCost, without.wolse.totalCost - 244.8);
  assert.ok(withTax.wolse.totalCost < without.wolse.totalCost);
  assert.ok(withTax.diff < without.diff);
});

test("손익분기 월세: 세액공제 없이는 (전세 총비용 - 보증금 기회비용) / 개월 수", () => {
  approx(calculateBreakEvenRent(2276.8, 10000, 0, 2), (2276.8 - 600) / 24);
  approx(calculateBreakEvenRent(2276.8, 10000, 9000, 2), (2276.8 - 600) / 24);
  approx(calculateBreakEvenRent(2276.8, 0, 0, 1), 2276.8 / 12);
});

test("손익분기 월세: 세액공제 대상이면 환급을 감안하며 공제 한도를 넘으면 고정 환급으로 재계산한다", () => {
  // 공제 한도 이내: rent × (24 - 12 × 0.17 × 2) = 1000 → 50.2
  approx(calculateBreakEvenRent(1000, 0, 4000, 2), 1000 / (24 - 12 * 0.17 * 2));
  // 공제 한도 초과: (costToMatch + 고정 환급 340) / 24
  approx(calculateBreakEvenRent(2276.8, 10000, 4000, 2), (1676.8 + 340) / 24);
});

test("손익분기 월세: 손익분기 월세를 적용한 월세 총비용은 전세 총비용과 같다", () => {
  for (const annualIncome of [0, 4000, 7000, 9000]) {
    const jeonse = calculateJeonseCost(JEONSE_COST_INPUT);
    const rent = calculateBreakEvenRent(jeonse.totalCost, 10000, annualIncome, 2);
    const wolse = calculateWolseCost({
      ...WOLSE_COST_INPUT,
      monthlyRent: rent,
      annualIncome,
    });
    approx(wolse.totalCost, jeonse.totalCost, 1e-6);
  }
});

test("시뮬레이션: 보증금 0부터 전세 보증금까지 21개 점을 만들고 전세 비용은 고정이다", () => {
  const data = generateSimulationData(COMPARISON_INPUT, 20);
  assert.equal(data.length, 21);
  assert.deepEqual(
    data.slice(0, 3).map((p) => p.wolseDeposit),
    [0, 1500, 3000]
  );
  assert.equal(data[20].wolseDeposit, 30000);
  assert.equal(data[20].monthlyRent, 0);
  assert.ok(isMonotonic(data.map((p) => p.wolseDeposit), "non-decreasing"));
  assert.ok(isMonotonic(data.map((p) => p.monthlyRent), "non-increasing"));
  for (const point of data) {
    approx(point.jeonseTotalCost, 2276.8);
    approx(point.diff, point.wolseTotalCost - point.jeonseTotalCost);
  }
  // 보증금 0이면 월세는 30000 × 4.5% / 12 = 112.5만원
  assert.equal(data[0].monthlyRent, 112.5);
  assert.equal(data[0].wolseTotalCost, 2700);
  approx(data[0].diff, 423.2);
  // 보증금이 늘수록 월세 총비용은 줄어든다 (월세 60만원 기준 1440 + 기회비용 600)
  assert.ok(isMonotonic(data.map((p) => p.wolseTotalCost), "non-increasing"));
});

// ─── jeonse-vs-buy (전세 vs 매매) ───

const JEONSE_VS_BUY_INPUT = {
  comparisonYears: 3,
  jeonseDeposit: 30000,
  jeonseOwnCapital: 10000,
  jeonseLoanRate: 4.0,
  jeonseRenewalRate: 5,
  purchasePrice: 50000,
  buyOwnCapital: 20000,
  mortgageRate: 4.5,
  repaymentType: "bullet",
  expectedAppreciation: 0,
  acquisitionTaxRate: 1.1,
};

test("전세 vs 매매: 전세 비용은 이자 + 보증보험 + 기회비용을 해마다 누적하고 2년마다 갱신 인상을 반영한다", () => {
  const result = calculateJeonseVsBuy(JEONSE_VS_BUY_INPUT);
  // 1·2년차: 800 + 38.4 + 300 = 1138.4, 3년차(갱신 31,500): 860 + 40.32 + 300 = 1200.32
  assert.equal(result.jeonseTotalCost, 3477);
  assert.deepEqual(
    result.yearlyBreakdown.map((row) => row.jeonseCumulativeCost),
    [1138, 2277, 3477]
  );
});

test("전세 vs 매매: 매매 비용은 취득세 + 주담대 이자 + 자기자본 기회비용이고 만기일시는 원금을 갚지 않는다", () => {
  const result = calculateJeonseVsBuy(JEONSE_VS_BUY_INPUT);
  // 취득세 550 + (이자 1350 + 기회비용 600) × 3년 = 6400
  assert.equal(result.buyTotalCost, 6400);
  assert.deepEqual(
    result.yearlyBreakdown.map((row) => row.buyCumulativeCost),
    [2500, 4450, 6400]
  );
  assert.deepEqual(
    result.yearlyBreakdown.map((row) => row.year),
    [1, 2, 3]
  );
});

test("전세 vs 매매: 예상 상승률이 0이면 차이는 매매 총비용 - 전세 총비용이고 전세가 유리하다", () => {
  const result = calculateJeonseVsBuy(JEONSE_VS_BUY_INPUT);
  assert.equal(result.buyAssetAppreciation, 0);
  assert.equal(result.diff, 2923);
  assert.equal(result.advantage, "jeonse");
});

test("전세 vs 매매: 시세 상승이 커지면 차이는 줄어들고 매매가 유리해진다", () => {
  const diffs = [0, 2, 5, 10].map((expectedAppreciation) =>
    calculateJeonseVsBuy({ ...JEONSE_VS_BUY_INPUT, expectedAppreciation })
  );
  assert.ok(isMonotonic(diffs.map((r) => r.buyAssetAppreciation), "non-decreasing"));
  assert.ok(isMonotonic(diffs.map((r) => r.diff), "non-increasing"));
  assert.equal(diffs[0].advantage, "jeonse");
  assert.equal(diffs[2].advantage, "buy");
  // 50000 × (1.05³ - 1) = 7881.25
  assert.equal(diffs[2].buyAssetAppreciation, 7881);
  assert.equal(diffs[2].diff, -4958);
  // 전세 비용은 상승률과 무관하다
  for (const r of diffs) assert.equal(r.jeonseTotalCost, 3477);
});

test("전세 vs 매매: 손익분기 상승률은 매매 순비용이 전세 비용과 같아지는 연율이다", () => {
  const result = calculateJeonseVsBuy(JEONSE_VS_BUY_INPUT);
  // ((6400 - 3477.12) / 50000 + 1)^(1/3) - 1 ≈ 1.91%
  assert.equal(result.breakEvenAppreciation, 1.91);
  const atBreakEven = calculateJeonseVsBuy({
    ...JEONSE_VS_BUY_INPUT,
    expectedAppreciation: result.breakEvenAppreciation,
  });
  assert.ok(Math.abs(atBreakEven.diff) < 10);
  assert.equal(atBreakEven.advantage, "equal");

  // 매매가 이미 유리한 경우 손익분기 상승률은 0이다
  const alreadyBuy = calculateJeonseVsBuy({
    ...JEONSE_VS_BUY_INPUT,
    purchasePrice: 30000,
    buyOwnCapital: 30000,
  });
  assert.equal(alreadyBuy.advantage, "buy");
  assert.equal(alreadyBuy.breakEvenAppreciation, 0);
  assert.equal(alreadyBuy.diff, -447);
});

test("전세 vs 매매: 원금을 갚는 상환 방식일수록 이자가 줄어 매매 총비용도 줄어든다", () => {
  const bullet = calculateJeonseVsBuy({ ...JEONSE_VS_BUY_INPUT, repaymentType: "bullet" });
  const equalPrincipalInterest = calculateJeonseVsBuy({ ...JEONSE_VS_BUY_INPUT, repaymentType: "equalPrincipalInterest" });
  const equalPrincipal = calculateJeonseVsBuy({ ...JEONSE_VS_BUY_INPUT, repaymentType: "equalPrincipal" });
  assert.equal(bullet.buyTotalCost, 6400);
  assert.equal(equalPrincipalInterest.buyTotalCost, 6303);
  assert.equal(equalPrincipal.buyTotalCost, 6203);
  assert.ok(bullet.buyTotalCost > equalPrincipalInterest.buyTotalCost);
  assert.ok(equalPrincipalInterest.buyTotalCost > equalPrincipal.buyTotalCost);
  // 상환 방식은 매매 비용에만 영향을 준다
  assert.equal(equalPrincipalInterest.jeonseTotalCost, bullet.jeonseTotalCost);
  // 만기일시는 매년 이자가 같으므로 연도별 누적 증분이 일정하다
  const increments = bullet.yearlyBreakdown.map((row, i, rows) =>
    i === 0 ? row.buyCumulativeCost : row.buyCumulativeCost - rows[i - 1].buyCumulativeCost
  );
  assert.deepEqual(increments, [2500, 1950, 1950]);
});

test("전세 vs 매매: 갱신 인상률이 0이면 전세 연도별 비용 증분은 일정하다", () => {
  const result = calculateJeonseVsBuy({ ...JEONSE_VS_BUY_INPUT, jeonseRenewalRate: 0 });
  assert.equal(result.jeonseTotalCost, 3415);
  assert.deepEqual(
    result.yearlyBreakdown.map((row) => row.jeonseCumulativeCost),
    [1138, 2277, 3415]
  );
  assert.ok(result.jeonseTotalCost < calculateJeonseVsBuy(JEONSE_VS_BUY_INPUT).jeonseTotalCost);
});

test("전세 vs 매매: 10년 비교에서도 연도별 누적 비용은 단조 증가하고 마지막 해가 총비용이다", () => {
  const result = calculateJeonseVsBuy({ ...JEONSE_VS_BUY_INPUT, comparisonYears: 10 });
  assert.equal(result.yearlyBreakdown.length, 10);
  const jeonse = result.yearlyBreakdown.map((row) => row.jeonseCumulativeCost);
  const buy = result.yearlyBreakdown.map((row) => row.buyCumulativeCost);
  assert.ok(isMonotonic(jeonse, "non-decreasing"));
  assert.ok(isMonotonic(buy, "non-decreasing"));
  assert.equal(jeonse[9], result.jeonseTotalCost);
  assert.equal(buy[9], result.buyTotalCost);
  assert.equal(result.jeonseTotalCost, 12686);
  assert.equal(result.buyTotalCost, 20050);
  // 10년간 갱신은 3·5·7·9년차 4회다: 30000 → 31500 → 33075 → 34729 → 36465
  assert.ok(result.jeonseTotalCost > 1138.4 * 10);
  assert.ok(result.breakEvenAppreciation >= 0);
});
