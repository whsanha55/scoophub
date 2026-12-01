import assert from "node:assert/strict";
import { test } from "node:test";
import { register } from "node:module";

// calculators lib는 내부 import에 `@/` 경로 별칭과 확장자 없는 상대 경로를 쓰므로
// Node가 그대로는 해석하지 못한다. 테스트에서만 `@/` → src/ 매핑과 `.ts` 확장자
// 보완을 하는 resolve 훅을 등록해 원본 모듈을 수정 없이 그대로 불러온다.
const SRC = new URL("../src/", import.meta.url).href;
register(
  `data:text/javascript,${encodeURIComponent(`
export async function resolve(specifier, context, next) {
  const spec = specifier.startsWith("@/")
    ? new URL(specifier.slice(2), ${JSON.stringify(SRC)}).href
    : specifier;
  try {
    return await next(spec, context);
  } catch (error) {
    if (error.code === "ERR_MODULE_NOT_FOUND" && !/\\.[a-z]+$/i.test(spec)) {
      return next(spec + ".ts", context);
    }
    throw error;
  }
}
`)}`,
  import.meta.url,
);

const LIB = "../src/domains/calculators/lib";
const { calculateSalaryNet } = await import(`${LIB}/calculators/tax/salary-net.ts`);
const { calculateFreelancerTax } = await import(`${LIB}/calculators/tax/freelancer-tax.ts`);
const { calculateBonusTax } = await import(`${LIB}/calculators/tax/bonus-tax.ts`);
const { calculateCombinedIncomeTax } = await import(`${LIB}/calculators/tax/combined-income-tax.ts`);
const { calculateStockTax } = await import(`${LIB}/calculators/tax/stock-tax-calc.ts`);
const { calculateVat, SIMPLIFIED_VAT_RATES } = await import(`${LIB}/calculators/tax/vat-calc.ts`);
const {
  estimatePrepaidTax,
  estimateNationalPension,
  estimateHealthInsurance,
  determineExpenseRateType,
} = await import(`${LIB}/calculators/tax/auto-estimate.ts`);
const { estimateMonthlyIncomeTax } = await import(`${LIB}/data/tax/simplified-tax-table.ts`);
const { calculateTaxByBracket } = await import(`${LIB}/data/tax/tax-brackets.ts`);
const { calculateEarnedIncomeDeduction } = await import(`${LIB}/data/tax/earned-income-deduction.ts`);
const { EXPENSE_RATES, findExpenseRate } = await import(`${LIB}/data/tax/expense-rates.ts`);
const { decodeShareParams } = await import(`${LIB}/shared.ts`);

// ---------- 공용 데이터 / 헬퍼 ----------

test("근로소득공제는 구간별 공식(base + 초과분×rate)을 따른다", () => {
  assert.equal(calculateEarnedIncomeDeduction(0), 0);
  assert.equal(calculateEarnedIncomeDeduction(3_000_000), 2_100_000); // 3,000,000 × 70%
  assert.equal(calculateEarnedIncomeDeduction(30_000_000), 9_750_000); // 7,500,000 + 15,000,000 × 15%
  assert.equal(calculateEarnedIncomeDeduction(50_000_000), 12_250_000); // 12,000,000 + 5,000,000 × 5%
  assert.equal(calculateEarnedIncomeDeduction(120_000_000), 15_150_000); // 14,750,000 + 20,000,000 × 2%
});

test("종합소득세 산출세액은 과세표준×rate−deduction이고 음수·0은 0이다", () => {
  assert.equal(calculateTaxByBracket(0), 0);
  assert.equal(calculateTaxByBracket(-5_000_000), 0);
  assert.equal(calculateTaxByBracket(10_000_000), 600_000); // 6%
  assert.equal(calculateTaxByBracket(30_000_000), 3_240_000); // 30,000,000 × 15% − 1,260,000
  assert.equal(calculateTaxByBracket(2_000_000_000), 834_060_000); // 45% 구간
});

test("간이세액표 추정치는 연환산 후 12로 나눈 값을 반올림하고 부양가족이 많으면 줄어든다", () => {
  assert.equal(estimateMonthlyIncomeTax(0), 0);
  assert.equal(estimateMonthlyIncomeTax(-1), 0);
  // 월 300만원: 과세 23,850,000 → 2,317,500 − 70,000 = 2,247,500 / 12 = 187,291.67
  assert.equal(estimateMonthlyIncomeTax(3_000_000, 1), 187_292);
  // 부양가족 2명: 과세 22,350,000 → 2,092,500 − 70,000 = 2,022,500 / 12 = 168,541.67
  assert.equal(estimateMonthlyIncomeTax(3_000_000, 2), 168_542);
  assert.equal(estimateMonthlyIncomeTax(2_800_000, 1), 161_792);
  assert.equal(estimateMonthlyIncomeTax(8_800_000, 1), 1_310_275);
});

test("3.3% 원천징수 추정액은 매출의 3.3%를 반올림한다", () => {
  assert.equal(estimatePrepaidTax(30_000_000), 990_000);
  assert.equal(estimatePrepaidTax(0), 0);
});

test("국민연금 추정액은 월 소득을 하한·상한 기준소득으로 묶은 뒤 9.5%를 12개월치 더한다", () => {
  assert.equal(estimateNationalPension(0), 0);
  // 월 100,000 → 하한 400,000 기준: 38,000 × 12
  assert.equal(estimateNationalPension(1_200_000), 456_000);
  // 월 1,000,000 → 95,000 × 12
  assert.equal(estimateNationalPension(12_000_000), 1_140_000);
  // 월 10,000,000 → 상한 6,370,000 기준: 605,150 × 12
  assert.equal(estimateNationalPension(120_000_000), 7_261_800);
});

test("건강보험 추정액은 소득의 7.19%를 반올림하고 0 이하는 0이다", () => {
  assert.equal(estimateHealthInsurance(10_000_000), 719_000);
  assert.equal(estimateHealthInsurance(0), 0);
});

test("경비율 유형은 매출이 기준금액 미만이면 단순, 이상이면 기준경비율이다", () => {
  assert.equal(determineExpenseRateType(23_999_999, 24_000_000), "simple");
  assert.equal(determineExpenseRateType(24_000_000, 24_000_000), "standard");
  assert.equal(determineExpenseRateType(50_000_000, 24_000_000), "standard");
});

test("업종별 경비율 데이터는 코드가 유일하고 단순경비율이 기준경비율보다 항상 높다", () => {
  assert.equal(EXPENSE_RATES.length, 15);
  assert.equal(new Set(EXPENSE_RATES.map((e) => e.code)).size, EXPENSE_RATES.length);
  for (const rate of EXPENSE_RATES) {
    assert.ok(rate.simpleRate > rate.standardRate, `${rate.code} 단순경비율이 기준경비율보다 높아야 한다`);
    assert.ok(rate.threshold > 0, `${rate.code} 기준금액이 양수여야 한다`);
  }
  assert.deepEqual(findExpenseRate("940909"), {
    code: "940909",
    name: "기타 자영업 (개발자, 디자이너 등)",
    simpleRate: 64.1,
    standardRate: 11.7,
    threshold: 24_000_000,
  });
  assert.equal(findExpenseRate("nope"), undefined);
});

test("간이과세 부가가치율 테이블은 6개 업종을 가지고 비율은 0~100% 범위다", () => {
  assert.deepEqual(Object.keys(SIMPLIFIED_VAT_RATES), [
    "retail",
    "manufacturing",
    "hospitality",
    "construction",
    "realestate",
    "service",
  ]);
  for (const { rate } of Object.values(SIMPLIFIED_VAT_RATES)) {
    assert.ok(rate > 0 && rate <= 100);
  }
  assert.equal(SIMPLIFIED_VAT_RATES.service.rate, 30);
});

test("공유 링크 파라미터 디코더는 빈 값을 제외한 키·값을 그대로 돌려준다", () => {
  assert.deepEqual(decodeShareParams(new URLSearchParams("revenue=3000&industryCode=940909&empty=&x=0")), {
    revenue: "3000",
    industryCode: "940909",
    x: "0",
  });
  assert.deepEqual(decodeShareParams(new URLSearchParams("")), {});
});

// ---------- 연봉 실수령액 (salary-net) ----------

test("연봉 3,600만원 실수령액은 간이세액 + 지방세 + 4대보험을 공제한 값이다", () => {
  const result = calculateSalaryNet({ annualSalary: 36_000_000, dependents: 1, nonTaxAllowance: 200_000 });
  assert.equal(result.monthlySalary, 3_000_000);
  assert.equal(result.taxableMonthly, 2_800_000);
  assert.equal(result.monthlyIncomeTax, 161_792);
  assert.equal(result.monthlyLocalTax, 16_179);
  // 국민연금 4.5%, 건보 3.595%, 장기요양 건보×13.14%, 고용 0.9%
  assert.deepEqual(result.monthlyInsurance, {
    pension: 142_500,
    health: 107_850,
    longTermCare: 14_171,
    employment: 27_000,
    total: 291_521,
  });
  assert.equal(result.totalDeduction, 469_492);
  assert.equal(result.monthlyNet, 2_530_508);
  assert.equal(result.annualNet, 30_366_096);
  assert.equal(result.deductionRate, 15.6);
});

test("연봉 실수령액은 부양가족이 많거나 연봉이 높을수록 월 실수령액이 늘어난다", () => {
  const one = calculateSalaryNet({ annualSalary: 36_000_000, dependents: 1, nonTaxAllowance: 200_000 });
  const two = calculateSalaryNet({ annualSalary: 36_000_000, dependents: 2, nonTaxAllowance: 200_000 });
  assert.equal(two.monthlyNet, 2_551_133);
  assert.ok(two.monthlyNet > one.monthlyNet);

  const higher = calculateSalaryNet({ annualSalary: 50_000_000, dependents: 1, nonTaxAllowance: 200_000 });
  assert.equal(higher.monthlyNet, 3_416_604);
  assert.ok(higher.monthlyNet > one.monthlyNet);
});

test("국민연금은 기준소득 하한·상한으로 묶이므로 저소득·고소득에서 공제액이 고정된다", () => {
  // 월 100,000은 하한 400,000으로 보정 → 연금 19,000
  const low = calculateSalaryNet({ annualSalary: 1_200_000, dependents: 1, nonTaxAllowance: 0 });
  assert.equal(low.monthlyInsurance.pension, 19_000);
  // 월 20,000,000은 상한 6,370,000으로 보정 → 연금 302,575
  const high = calculateSalaryNet({ annualSalary: 240_000_000, dependents: 1, nonTaxAllowance: 0 });
  assert.equal(high.monthlyInsurance.pension, 302_575);
  assert.equal(high.monthlyInsurance.health, Math.round(20_000_000 * 0.03595));
});

test("연봉 실수령액 구성항목의 합은 총 공제액·실수령액과 일치한다", () => {
  for (const annualSalary of [0, 6_000_000, 24_000_000, 48_000_000, 96_000_000, 300_000_000]) {
    const r = calculateSalaryNet({ annualSalary, dependents: 2, nonTaxAllowance: 100_000 });
    assert.equal(r.monthlyInsurance.total, r.monthlyInsurance.pension + r.monthlyInsurance.health + r.monthlyInsurance.longTermCare + r.monthlyInsurance.employment);
    assert.equal(r.totalDeduction, r.monthlyIncomeTax + r.monthlyLocalTax + r.monthlyInsurance.total);
    assert.equal(r.monthlyNet, r.monthlySalary - r.totalDeduction);
    assert.equal(r.annualNet, r.monthlyNet * 12);
    assert.equal(r.taxableMonthly, Math.max(r.monthlySalary - 100_000, 0));
    assert.equal(r.monthlyLocalTax, Math.round(r.monthlyIncomeTax * 0.1));
    assert.ok(r.monthlyIncomeTax >= 0);
  }
});

// ---------- 프리랜서 세금 (freelancer-tax) ----------

const FREELANCER_BASE = {
  totalRevenue: 30_000_000,
  simpleRate: 64.1,
  standardRate: 11.7,
  dependents: 1,
  prepaidTax: 990_000,
  nationalPension: 1_000_000,
  healthInsurance: 0,
  otherDeductions: 0,
};

test("프리랜서 단순경비율 64.1% 적용 시 단계별 금액과 환급액을 손계산과 일치한다", () => {
  const r = calculateFreelancerTax({ ...FREELANCER_BASE, expenseRateType: "simple" });
  assert.equal(r.expenses, 19_230_000); // 30,000,000 × 64.1%
  assert.equal(r.income, 10_770_000);
  assert.equal(r.personalExemption, 1_500_000);
  assert.equal(r.pensionDeduction, 1_000_000);
  assert.equal(r.totalDeduction, 2_500_000);
  assert.equal(r.taxableIncome, 8_270_000);
  assert.equal(r.calculatedTax, 496_200); // 6%
  assert.equal(r.taxCredit, 9_924); // 산출세액 × 2%
  assert.equal(r.determinedTax, 486_276);
  assert.equal(r.localTax, 48_628); // 결정세액 × 10% 반올림
  assert.equal(r.totalTax, 534_904);
  assert.equal(r.refundOrPayment, 455_096); // 990,000 − 534,904
  assert.equal(r.isRefund, true);
});

test("기준경비율을 적용하면 소득이 커져 같은 매출에서 세액이 단순경비율보다 크다", () => {
  const r = calculateFreelancerTax({ ...FREELANCER_BASE, expenseRateType: "standard" });
  assert.equal(r.expenses, 3_510_000); // 30,000,000 × 11.7%
  assert.equal(r.income, 26_490_000);
  assert.equal(r.taxableIncome, 23_990_000);
  assert.equal(r.calculatedTax, 2_338_500); // 23,990,000 × 15% − 1,260,000
  assert.equal(r.taxCredit, 46_770);
  assert.equal(r.totalTax, 2_520_903);
  assert.equal(r.refundOrPayment, -1_530_903);
  assert.equal(r.isRefund, false);

  const simple = calculateFreelancerTax({ ...FREELANCER_BASE, expenseRateType: "simple" });
  assert.ok(r.totalTax > simple.totalTax);
});

test("소득이 공제액보다 작으면 세액은 0이고 기납부세액 전액이 환급된다", () => {
  const r = calculateFreelancerTax({
    ...FREELANCER_BASE,
    totalRevenue: 1_000_000,
    prepaidTax: 33_000,
    nationalPension: 0,
    expenseRateType: "simple",
  });
  assert.equal(r.taxableIncome, 0);
  assert.equal(r.calculatedTax, 0);
  assert.equal(r.taxCredit, 0);
  assert.equal(r.totalTax, 0);
  assert.equal(r.refundOrPayment, 33_000);
  assert.equal(r.isRefund, true);
});

test("세액공제는 산출세액의 2%이고 60만원을 넘지 않는다", () => {
  const huge = calculateFreelancerTax({
    ...FREELANCER_BASE,
    totalRevenue: 3_000_000_000,
    prepaidTax: 99_000_000,
    nationalPension: 0,
    expenseRateType: "standard",
  });
  assert.equal(huge.taxCredit, 600_000);
  assert.ok(huge.calculatedTax * 0.02 > 600_000);
});

test("프리랜서 세액은 매출에 단조롭고 부분 합계·환급 부호가 일관된다", () => {
  for (const expenseRateType of ["simple", "standard"]) {
    let prevTotalTax = -1;
    for (const totalRevenue of [0, 5_000_000, 15_000_000, 30_000_000, 60_000_000, 120_000_000, 300_000_000]) {
      const r = calculateFreelancerTax({
        ...FREELANCER_BASE,
        totalRevenue,
        expenseRateType,
        prepaidTax: estimatePrepaidTax(totalRevenue),
        nationalPension: estimateNationalPension(totalRevenue * (1 - 64.1 / 100)),
        healthInsurance: 200_000,
        otherDeductions: 300_000,
      });
      assert.ok(r.totalTax >= prevTotalTax, `${expenseRateType} ${totalRevenue}: 세액이 줄어들면 안 된다`);
      assert.ok(r.totalTax >= 0);
      assert.equal(r.expenses, Math.round(totalRevenue * ((expenseRateType === "simple" ? 64.1 : 11.7) / 100)));
      assert.equal(r.income, totalRevenue - r.expenses);
      assert.equal(
        r.totalDeduction,
        r.personalExemption + r.pensionDeduction + r.healthDeduction + 300_000,
      );
      assert.equal(r.taxableIncome, Math.max(r.income - r.totalDeduction, 0));
      assert.equal(r.calculatedTax, calculateTaxByBracket(r.taxableIncome));
      assert.equal(r.taxCredit, Math.min(r.calculatedTax * 0.02, 600_000));
      assert.equal(r.determinedTax, r.calculatedTax - r.taxCredit);
      assert.equal(r.localTax, Math.round(r.determinedTax * 0.1));
      assert.equal(r.totalTax, r.determinedTax + r.localTax);
      assert.equal(r.refundOrPayment, r.prepaidTax - r.totalTax);
      assert.equal(r.isRefund, r.refundOrPayment >= 0);
      prevTotalTax = r.totalTax;
    }
  }
});

// ---------- 성과급 실수령액 (bonus-tax) ----------

const BONUS_BASE = { monthlySalary: 3_000_000, dependents: 1, nonTaxAllowance: 200_000 };

test("성과급 600만원은 합산과세·4대보험 차감분을 공제한 실수령액을 돌려준다", () => {
  const r = calculateBonusTax({ ...BONUS_BASE, bonusAmount: 6_000_000 });
  assert.equal(r.monthlyIncomeTax, 161_792);
  assert.equal(r.monthlyLocalTax, 16_179);
  assert.equal(r.monthlyInsurance.total, 291_521);
  assert.equal(r.normalNetPay, 2_530_508);
  // (월 과세 2,800,000 + 성과급 6,000,000) 세액 1,310,275 − 평소 세액 161,792
  assert.equal(r.bonusIncomeTax, 1_148_483);
  assert.equal(r.bonusLocalTax, 114_848);
  assert.deepEqual(r.bonusInsurance, {
    pension: 160_075, // 상한 기준 연금 302,575 − 평소 142,500
    health: 215_700, // 6,000,000 × 3.595%
    longTermCare: 28_343, // 건보 × 13.14%
    employment: 54_000, // 6,000,000 × 0.9%
    total: 458_118,
  });
  assert.equal(r.bonusDeductions, 1_721_449);
  assert.equal(r.netBonus, 4_278_551);
  assert.equal(r.deductionRate, 28.7);
  assert.equal(r.bonusMonthNetPay, 6_809_059);
});

test("성과급이 0이면 성과급 관련 공제는 모두 0이고 지급 월 실수령액은 평소와 같다", () => {
  const r = calculateBonusTax({ ...BONUS_BASE, bonusAmount: 0 });
  assert.equal(r.bonusIncomeTax, 0);
  assert.equal(r.bonusLocalTax, 0);
  assert.deepEqual(r.bonusInsurance, { pension: 0, health: 0, longTermCare: 0, employment: 0, total: 0 });
  assert.equal(r.bonusDeductions, 0);
  assert.equal(r.netBonus, 0);
  assert.equal(r.deductionRate, 0);
  assert.equal(r.bonusMonthNetPay, r.normalNetPay);
});

test("성과급 실수령액은 성과급보다 작고 공제 합계·지급 월 실수령액이 일관된다", () => {
  let prevNet = -1;
  for (const bonusAmount of [1_000_000, 3_000_000, 6_000_000, 12_000_000, 30_000_000]) {
    const r = calculateBonusTax({ ...BONUS_BASE, bonusAmount });
    assert.ok(r.netBonus > prevNet, `${bonusAmount}: 성과급이 커지면 실수령액도 커져야 한다`);
    assert.ok(r.netBonus <= bonusAmount);
    assert.equal(r.bonusInsurance.total, r.bonusInsurance.pension + r.bonusInsurance.health + r.bonusInsurance.longTermCare + r.bonusInsurance.employment);
    assert.equal(r.bonusDeductions, r.bonusIncomeTax + r.bonusLocalTax + r.bonusInsurance.total);
    assert.equal(r.netBonus, bonusAmount - r.bonusDeductions);
    assert.equal(r.bonusMonthNetPay, r.normalNetPay + r.netBonus);
    assert.equal(r.bonusLocalTax, Math.round(r.bonusIncomeTax * 0.1));
    assert.equal(r.deductionRate, Math.round((r.bonusDeductions / bonusAmount) * 1000) / 10);
    prevNet = r.netBonus;
  }
});

// ---------- 종합소득세 (combined-income-tax) ----------

const COMBINED_BASE = {
  salary: 36_000_000,
  salaryTaxPaid: 1_941_500,
  businesses: [{ revenue: 30_000_000, expenseRate: 64.1, taxPaid: 990_000 }],
  dependents: 1,
  nationalPension: 0,
  healthInsurance: 0,
  otherDeductions: 0,
};

test("근로 3,600만원 + 사업 3,000만원 종합소득세를 손계산과 일치한다", () => {
  const r = calculateCombinedIncomeTax(COMBINED_BASE);
  assert.equal(r.earnedIncomeDeduction, 10_650_000);
  assert.equal(r.salaryIncome, 25_350_000);
  assert.deepEqual(r.bizDetails, [{ revenue: 30_000_000, expenses: 19_230_000, income: 10_770_000 }]);
  assert.equal(r.bizIncome, 10_770_000);
  assert.equal(r.totalIncome, 36_120_000);
  assert.equal(r.personalExemption, 1_500_000);
  assert.equal(r.totalDeduction, 1_500_000);
  assert.equal(r.taxableIncome, 34_620_000);
  assert.equal(r.calculatedTax, 3_933_000); // 34,620,000 × 15% − 1,260,000
  assert.equal(r.determinedTax, 3_854_340);
  assert.equal(r.localTax, 385_434);
  assert.equal(r.totalTax, 4_239_774);
  assert.equal(r.totalPrepaid, 2_931_500);
  assert.equal(r.refundOrPayment, -1_308_274);
  assert.equal(r.isRefund, false);
  assert.equal(r.salaryOnlyTax, 2_498_265);
  assert.equal(r.additionalBurden, 1_741_509);
  assert.equal(r.effectiveRate, 5.8); // 1,741,509 / 30,000,000 × 100
});

test("사업소득이 없으면 근로소득만의 세액과 같고 추가 부담은 0이다", () => {
  const r = calculateCombinedIncomeTax({ ...COMBINED_BASE, businesses: [] });
  assert.equal(r.bizIncome, 0);
  assert.deepEqual(r.bizDetails, []);
  assert.equal(r.totalIncome, r.salaryIncome);
  assert.equal(r.totalTax, r.salaryOnlyTax);
  assert.equal(r.additionalBurden, 0);
  assert.equal(r.effectiveRate, 0);
  assert.equal(r.refundOrPayment, 1_941_500 - r.totalTax);
});

test("종합소득세는 부업 매출에 단조롭고 합계·환급 부호가 일관된다", () => {
  let prevTotalTax = -1;
  for (const revenue of [0, 10_000_000, 30_000_000, 80_000_000, 200_000_000]) {
    const r = calculateCombinedIncomeTax({
      ...COMBINED_BASE,
      nationalPension: 900_000,
      healthInsurance: 1_500_000,
      otherDeductions: 2_000_000,
      businesses: revenue > 0 ? [{ revenue, expenseRate: 64.1, taxPaid: estimatePrepaidTax(revenue) }] : [],
    });
    assert.ok(r.totalTax >= prevTotalTax, `${revenue}: 부업 매출이 커지면 세액이 줄어들면 안 된다`);
    assert.equal(r.salaryIncome, COMBINED_BASE.salary - r.earnedIncomeDeduction);
    assert.equal(r.totalIncome, r.salaryIncome + r.bizIncome);
    assert.equal(r.totalDeduction, r.personalExemption + 900_000 + 1_500_000 + 2_000_000);
    assert.equal(r.taxableIncome, Math.max(r.totalIncome - r.totalDeduction, 0));
    assert.equal(r.localTax, Math.round(r.determinedTax * 0.1));
    assert.equal(r.totalTax, r.determinedTax + r.localTax);
    assert.equal(r.totalPrepaid, COMBINED_BASE.salaryTaxPaid + (revenue > 0 ? estimatePrepaidTax(revenue) : 0));
    assert.equal(r.refundOrPayment, r.totalPrepaid - r.totalTax);
    assert.equal(r.isRefund, r.refundOrPayment >= 0);
    assert.ok(r.additionalBurden >= 0);
    assert.equal(r.additionalBurden, r.totalTax - r.salaryOnlyTax);
    prevTotalTax = r.totalTax;
  }
});

test("복수 사업소득은 각각 경비율을 적용해 합산한다", () => {
  const r = calculateCombinedIncomeTax({
    ...COMBINED_BASE,
    businesses: [
      { revenue: 10_000_000, expenseRate: 64.1, taxPaid: 330_000 },
      { revenue: 20_000_000, expenseRate: 80, taxPaid: 660_000 },
    ],
  });
  assert.deepEqual(r.bizDetails, [
    { revenue: 10_000_000, expenses: 6_410_000, income: 3_590_000 },
    { revenue: 20_000_000, expenses: 16_000_000, income: 4_000_000 },
  ]);
  assert.equal(r.bizIncome, 7_590_000);
  assert.equal(r.totalPrepaid, 1_941_500 + 330_000 + 660_000);
  assert.equal(r.effectiveRate, Math.round((r.additionalBurden / 30_000_000) * 1000) / 10);
});

// ---------- 해외주식 양도세 (stock-tax-calc) ----------

test("해외주식 양도차익 490만원은 250만원 공제 후 22% 과세한다", () => {
  const r = calculateStockTax({
    trades: [{ name: "AAPL", buyAmount: 10_000_000, sellAmount: 15_000_000, fees: 100_000 }],
  });
  assert.deepEqual(r.trades, [{ name: "AAPL", gain: 4_900_000 }]);
  assert.equal(r.totalGain, 4_900_000);
  assert.equal(r.basicDeduction, 2_500_000);
  assert.equal(r.taxBase, 2_400_000);
  assert.equal(r.capitalGainsTax, 480_000); // 20%
  assert.equal(r.localTax, 48_000); // 2%
  assert.equal(r.totalTax, 528_000);
  assert.equal(r.effectiveRate, 10.8); // 528,000 / 4,900,000
});

test("손익통산 후 250만원 이하면 기본공제가 차익까지만 적용되고 세액은 0이다", () => {
  const below = calculateStockTax({ trades: [{ name: "A", buyAmount: 8_000_000, sellAmount: 10_000_000, fees: 0 }] });
  assert.equal(below.totalGain, 2_000_000);
  assert.equal(below.basicDeduction, 2_000_000);
  assert.equal(below.taxBase, 0);
  assert.equal(below.totalTax, 0);
  assert.equal(below.effectiveRate, 0);

  const netted = calculateStockTax({
    trades: [
      { name: "A", buyAmount: 5_000_000, sellAmount: 10_000_000, fees: 0 },
      { name: "B", buyAmount: 8_000_000, sellAmount: 5_000_000, fees: 0 },
    ],
  });
  assert.deepEqual(netted.trades, [{ name: "A", gain: 5_000_000 }, { name: "B", gain: -3_000_000 }]);
  assert.equal(netted.totalGain, 2_000_000);
  assert.equal(netted.taxBase, 0);
  assert.equal(netted.totalTax, 0);
});

test("순손실이면 기본공제·과세표준·세액이 모두 0이다", () => {
  const r = calculateStockTax({ trades: [{ name: "A", buyAmount: 10_000_000, sellAmount: 9_000_000, fees: 0 }] });
  assert.equal(r.totalGain, -1_000_000);
  assert.equal(r.basicDeduction, 0);
  assert.equal(r.taxBase, 0);
  assert.equal(r.totalTax, 0);
  assert.equal(r.effectiveRate, 0);
});

test("해외주식 양도세 구성은 손익 합계·세액 합계·단조성을 만족한다", () => {
  let prevTotalTax = -1;
  for (const sellAmount of [1_000_000, 3_000_000, 3_500_000, 10_000_000, 50_000_000, 500_000_000]) {
    const r = calculateStockTax({
      trades: [
        { name: "A", buyAmount: 1_000_000, sellAmount, fees: 10_000 },
        { name: "B", buyAmount: 2_000_000, sellAmount: 2_500_000, fees: 0 },
      ],
    });
    assert.equal(r.totalGain, r.trades.reduce((sum, t) => sum + t.gain, 0));
    assert.equal(r.trades[0].gain, sellAmount - 1_000_000 - 10_000);
    assert.equal(r.basicDeduction, Math.min(2_500_000, Math.max(r.totalGain, 0)));
    assert.equal(r.taxBase, Math.max(r.totalGain - 2_500_000, 0));
    assert.equal(r.capitalGainsTax, Math.floor(r.taxBase * 0.2));
    assert.equal(r.localTax, Math.floor(r.capitalGainsTax * 0.1));
    assert.equal(r.totalTax, r.capitalGainsTax + r.localTax);
    assert.ok(r.totalTax >= prevTotalTax, `${sellAmount}: 매도금액이 커지면 세액이 줄어들면 안 된다`);
    assert.ok(r.totalTax >= 0);
    prevTotalTax = r.totalTax;
  }
});

// ---------- 부가세 (simplified-vs-general 페이지) ----------

test("일반과세 납부세액은 매출세액 − 매입세액이고 간이과세 비교값은 기본 30%다", () => {
  const r = calculateVat({ type: "general", salesAmount: 80_000_000, purchaseAmount: 20_000_000 });
  assert.equal(r.salesTax, 8_000_000);
  assert.equal(r.purchaseTax, 2_000_000);
  assert.equal(r.vatPayable, 6_000_000);
  assert.equal(r.generalVat, 6_000_000);
  assert.equal(r.simplifiedVat, 2_400_000); // 8,000,000 × 30%
});

test("간이과세 납부세액은 매출세액 × 업종별 부가가치율이고 매입세액은 공제하지 않는다", () => {
  const service = calculateVat({ type: "simplified", salesAmount: 80_000_000, purchaseAmount: 20_000_000, simplifiedIndustry: "service" });
  assert.equal(service.salesTax, 8_000_000);
  assert.equal(service.purchaseTax, 0);
  assert.equal(service.vatPayable, 2_400_000); // 30%
  assert.equal(service.simplifiedVat, 2_400_000);
  assert.equal(service.generalVat, 6_000_000);

  const retail = calculateVat({ type: "simplified", salesAmount: 80_000_000, purchaseAmount: 0, simplifiedIndustry: "retail" });
  assert.equal(retail.vatPayable, 1_200_000); // 15%
  assert.equal(retail.generalVat, 8_000_000);
});

test("간이과세 부가가치율은 알 수 없는 업종이거나 없을 때 30%로 떨어진다", () => {
  const unknown = calculateVat({ type: "simplified", salesAmount: 80_000_000, purchaseAmount: 0, simplifiedIndustry: "nope" });
  assert.equal(unknown.vatPayable, 2_400_000);
  const omitted = calculateVat({ type: "simplified", salesAmount: 80_000_000, purchaseAmount: 0 });
  assert.equal(omitted.vatPayable, 2_400_000);
});
