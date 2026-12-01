import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

// 계산기 lib는 Next의 `@/` 별칭과 확장자 없는 상대 경로로 import한다. Node에는 tsconfig paths가 없으므로
// 테스트에서만 `@/` → src/ 매핑과 `.ts` 확장자 보완을 resolve 훅으로 처리한다.
const SRC_DIR = fileURLToPath(new URL("../src/", import.meta.url));

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(pathToFileURL(path.join(SRC_DIR, `${specifier.slice(2)}.ts`)).href, context);
    }
    const isRelative = specifier.startsWith("./") || specifier.startsWith("../");
    if (isRelative && !/\.[a-z]+$/.test(specifier)) {
      try {
        return nextResolve(`${specifier}.ts`, context);
      } catch {
        return nextResolve(specifier, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

const LIB = "../src/domains/calculators/lib";
const { calculateVat } = await import(`${LIB}/calculators/tax/vat-calc.ts`);
const { calculateSeverance } = await import(`${LIB}/calculators/tax/severance-calc.ts`);
const { calculatePension } = await import(`${LIB}/calculators/tax/pension-calc.ts`);
const { getRetirementAge, PENSION_CONSTANTS } = await import(`${LIB}/data/tax/pension-data.ts`);
const { calculateInheritanceTax } = await import(`${LIB}/calculators/tax/inheritance-tax-calc.ts`);
const {
  calculateInheritanceGiftTax,
  GIFT_DEDUCTIONS,
  DONOR_RELATION_LABELS,
  INHERITANCE_TAX_BRACKETS,
} = await import(`${LIB}/data/tax/inheritance-gift-tax.ts`);
const { calculateUnemployment } = await import(`${LIB}/calculators/tax/unemployment-calc.ts`);
const { BENEFIT_DAYS, getServicePeriod } = await import(`${LIB}/data/tax/unemployment-benefits.ts`);
const { simulateTaxByRevenue } = await import(`${LIB}/calculators/tax/simulation.ts`);
const { EXPENSE_RATES } = await import(`${LIB}/data/tax/expense-rates.ts`);
const { TAX_BRACKETS_2025 } = await import(`${LIB}/data/tax/tax-brackets.ts`);
const { calculateCompoundInterest } = await import(`${LIB}/calculators/tax/compound-interest-calc.ts`);
const { INTEREST_TAX_RATES, COMPOUND_PERIODS_PER_YEAR } = await import(`${LIB}/data/tax/interest-tax-data.ts`);
const { TAX_CALENDAR, CATEGORY_LABELS, CATEGORY_COLORS } = await import(`${LIB}/data/tax/tax-calendar.ts`);
const { INSURANCE_RATES_2026 } = await import(`${LIB}/data/tax/insurance-rates.ts`);

function near(actual, expected, tolerance = 0.01) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} ≈ ${expected}`);
}

// ── 부가가치세 ────────────────────────────────────────────────────────────────

test("일반과세자 부가세는 매출세액에서 매입세액을 뺀 금액이고 간이 비교값은 30% 기준이다", () => {
  const r = calculateVat({ type: "general", salesAmount: 100_000_000, purchaseAmount: 50_000_000 });
  assert.equal(r.salesTax, 10_000_000);
  assert.equal(r.purchaseTax, 5_000_000);
  assert.equal(r.vatPayable, 5_000_000);
  assert.equal(r.generalVat, 5_000_000);
  assert.equal(r.simplifiedVat, 3_000_000);
});

test("간이과세자 부가세는 업종별 부가가치율을 매출세액에 곱하고 매입세액은 공제하지 않는다", () => {
  const construction = calculateVat({
    type: "simplified",
    salesAmount: 100_000_000,
    purchaseAmount: 50_000_000,
    simplifiedIndustry: "construction",
  });
  assert.equal(construction.salesTax, 10_000_000);
  assert.equal(construction.purchaseTax, 0);
  assert.equal(construction.vatPayable, 3_000_000);
  assert.equal(construction.simplifiedVat, 3_000_000);
  assert.equal(construction.generalVat, 5_000_000);

  const realestate = calculateVat({
    type: "simplified",
    salesAmount: 100_000_000,
    purchaseAmount: 0,
    simplifiedIndustry: "realestate",
  });
  assert.equal(realestate.vatPayable, 4_000_000);

  // 업종을 모르면 30%로 계산한다
  const unknown = calculateVat({ type: "simplified", salesAmount: 100_000_000, purchaseAmount: 0, simplifiedIndustry: "unknown" });
  const omitted = calculateVat({ type: "simplified", salesAmount: 100_000_000, purchaseAmount: 0 });
  assert.equal(unknown.vatPayable, 3_000_000);
  assert.equal(omitted.vatPayable, 3_000_000);
});

test("부가세 계산은 각 단계를 원 단위로 반올림한다", () => {
  const r = calculateVat({ type: "general", salesAmount: 1_234_567, purchaseAmount: 1_000_001 });
  assert.equal(r.salesTax, 123_457);
  assert.equal(r.purchaseTax, 100_000);
  assert.equal(r.vatPayable, 23_457);

  const s = calculateVat({ type: "simplified", salesAmount: 1_000_050, purchaseAmount: 0, simplifiedIndustry: "retail" });
  // 100,005 × 15% = 15,000.75 → 15,001
  assert.equal(s.salesTax, 100_005);
  assert.equal(s.vatPayable, 15_001);
});

// ── 퇴직금 ────────────────────────────────────────────────────────────────────

function severance(startDate, endDate, monthlySalary = 3_000_000, extra = {}) {
  return calculateSeverance({
    startDate,
    endDate,
    monthlySalary,
    monthlyFixedAllowance: 0,
    yearlyBonus: 0,
    yearlyAnnualLeaveAllowance: 0,
    monthlyOvertimePay: 0,
    ...extra,
  });
}

test("퇴직금은 3개월 임금의 1일 평균임금 × 30일 × 재직일수/365다", () => {
  const r = severance("2021-01-01", "2024-01-01");
  assert.equal(r.totalDays, 1095);
  assert.equal(r.yearsOfService, 3);
  // 2024-01-01 기준 3개월(2023-10-01~) 역일수 = 31 + 30 + 31
  assert.equal(r.threeMonthDays, 92);
  assert.equal(r.threeMonthWages, 9_000_000);
  assert.equal(r.dailyAvgWage, 97_826);
  assert.equal(r.severancePay, 8_804_340);
  assert.equal(r.retirementIncome, 8_804_340);
});

test("상여금·연차수당은 3/12로, 고정수당·시간외수당은 월급에 더해 3개월 임금을 구성한다", () => {
  const r = severance("2021-01-01", "2024-01-01", 3_000_000, {
    monthlyFixedAllowance: 200_000,
    yearlyBonus: 6_000_000,
    yearlyAnnualLeaveAllowance: 1_200_000,
    monthlyOvertimePay: 100_000,
  });
  // 3,300,000 × 3 + 6,000,000 × 3/12 + 1,200,000 × 3/12
  assert.equal(r.threeMonthWages, 11_700_000);
  assert.equal(r.dailyAvgWage, 127_174);
});

test("퇴직소득세는 근속연수공제 → 환산급여 → 환산급여공제 → 세율표 순으로 계산한다", () => {
  const r = severance("2021-01-01", "2024-01-01");
  // 근속 3년: 1,000,000 × 3
  assert.equal(r.serviceYearDeduction, 3_000_000);
  // (8,804,340 − 3,000,000) / 3 × 12
  assert.equal(r.convertedSalary, 23_217_360);
  // 8,000,000 + (23,217,360 − 8,000,000) × 60%
  assert.equal(r.convertedSalaryDeduction, 17_130_416);
  assert.equal(r.taxBase, 6_086_944);
  assert.equal(r.convertedTax, 365_217);
  assert.equal(r.retirementIncomeTax, 91_304);
  assert.equal(r.localIncomeTax, 9_130);
  assert.equal(r.totalTax, 100_434);
  assert.equal(r.netSeverancePay, 8_703_906);
});

test("퇴직금 구성 항목의 합은 총액과 일치하고 재직일수가 늘면 퇴직금도 늘어난다", () => {
  const r = severance("2014-01-01", "2024-01-01", 2_500_000, { yearlyBonus: 12_000_000 });
  assert.equal(r.retirementIncome, r.severancePay);
  assert.equal(r.localIncomeTax, Math.round(r.retirementIncomeTax * 0.1));
  assert.equal(r.totalTax, r.retirementIncomeTax + r.localIncomeTax);
  assert.equal(r.netSeverancePay, r.severancePay - r.totalTax);
  assert.ok(r.netSeverancePay > 0);
  assert.ok(r.totalTax >= 0);

  const one = severance("2023-01-01", "2024-01-01");
  const three = severance("2021-01-01", "2024-01-01");
  const ten = severance("2014-01-01", "2024-01-01");
  assert.ok(one.severancePay < three.severancePay && three.severancePay < ten.severancePay);
  assert.equal(ten.totalDays, 3652);
  assert.equal(ten.yearsOfService, 11);
});

// ── 국민연금 ──────────────────────────────────────────────────────────────────

test("수급개시연령은 출생연도 구간으로 정해진다", () => {
  assert.equal(getRetirementAge(1952), 60);
  assert.equal(getRetirementAge(1953), 61);
  assert.equal(getRetirementAge(1965), 64);
  assert.equal(getRetirementAge(1969), 65);
  assert.equal(getRetirementAge(2010), 65);
  assert.equal(PENSION_CONSTANTS.maxContributionMonths, 480);
});

test("국민연금 보험료와 기본연금액은 소득 상하한과 가입기간 공식을 따른다", () => {
  const r = calculatePension({ birthYear: 1980, currentAge: 46, monthlyIncome: 3_000_000, contributionMonths: 120 });
  assert.equal(r.retirementAge, 65);
  // 120개월 + (65 − 46) × 12
  assert.equal(r.totalContributionMonths, 348);
  assert.equal(r.monthlyContribution, 142_500);
  assert.equal(r.totalContributions, 49_590_000);
  // 0.415 × (2,989,237 + 3,000,000) × (1 + 0.05 × 9)
  assert.equal(r.normalMonthlyPension, 3_604_023);
  assert.equal(r.normalYearlyPension, 43_248_276);
});

test("가입기간 20년 미만은 소득대체율에 가입연수/20을 곱한다", () => {
  const r = calculatePension({ birthYear: 1980, currentAge: 65, monthlyIncome: 3_000_000, contributionMonths: 120 });
  assert.equal(r.totalContributionMonths, 120);
  // (2,989,237 + 3,000,000) × 0.415 × 10 / 20
  assert.equal(r.normalMonthlyPension, 1_242_767);
});

test("소득은 상하한으로 잘리고 가입기간은 480개월을 넘지 않는다", () => {
  // 240개월 + (65 − 40) × 12 = 540개월 → 상한 480개월
  const high = calculatePension({ birthYear: 1980, currentAge: 40, monthlyIncome: 10_000_000, contributionMonths: 240 });
  assert.equal(high.monthlyContribution, 302_575);
  assert.equal(high.totalContributionMonths, 480);

  const low = calculatePension({ birthYear: 1980, currentAge: 40, monthlyIncome: 100_000, contributionMonths: 120 });
  assert.equal(low.monthlyContribution, 19_000);
  // 상한 소득으로 가입한 사람의 연금이 하한 소득으로 가입한 사람보다 많다
  assert.ok(high.normalMonthlyPension > low.normalMonthlyPension);
  assert.ok(low.normalMonthlyPension > 0);
});

test("조기수령은 연 6% 감액, 연기수령은 연 7.2% 증액이 각각 1~5년 적용되고 손익분기점은 정상 수령 이후다", () => {
  const r = calculatePension({ birthYear: 1980, currentAge: 46, monthlyIncome: 3_000_000, contributionMonths: 120 });
  assert.deepEqual(r.earlyPensions.map((e) => e.years), [1, 2, 3, 4, 5]);
  assert.deepEqual(r.delayedPensions.map((d) => d.years), [1, 2, 3, 4, 5]);
  assert.equal(r.earlyPensions[0].age, 64);
  assert.equal(r.earlyPensions[0].reductionRate, 0.06);
  assert.equal(r.earlyPensions[0].monthlyAmount, 3_387_782);
  assert.equal(r.earlyPensions[4].monthlyAmount, 2_522_816);
  assert.equal(r.delayedPensions[0].age, 66);
  assert.equal(r.delayedPensions[4].increaseRate, 0.36);
  assert.equal(r.delayedPensions[4].monthlyAmount, 4_901_471);

  for (let i = 1; i < 5; i++) {
    assert.ok(r.earlyPensions[i - 1].monthlyAmount > r.earlyPensions[i].monthlyAmount);
    assert.ok(r.delayedPensions[i - 1].monthlyAmount < r.delayedPensions[i].monthlyAmount);
  }
  assert.ok(r.earlyPensions[0].monthlyAmount < r.normalMonthlyPension);
  assert.ok(r.normalMonthlyPension < r.delayedPensions[0].monthlyAmount);
  assert.equal(r.breakEvenAgeEarlyVsNormal, 82);
  assert.equal(r.breakEvenAgeNormalVsDelay, 84);
  assert.ok(r.breakEvenAgeEarlyVsNormal > r.retirementAge);
  assert.ok(r.breakEvenAgeNormalVsDelay > r.retirementAge + 5);
});

// ── 상속세·증여세 ─────────────────────────────────────────────────────────────

test("상속세 세율표는 누진 구간별 공제액으로 계산되고 구간 경계에서 연속이다", () => {
  assert.equal(calculateInheritanceGiftTax(0), 0);
  assert.equal(calculateInheritanceGiftTax(-1), 0);
  assert.equal(calculateInheritanceGiftTax(50_000_000), 5_000_000);
  assert.equal(calculateInheritanceGiftTax(100_000_000), 10_000_000);
  assert.equal(calculateInheritanceGiftTax(500_000_000), 90_000_000);
  assert.equal(calculateInheritanceGiftTax(1_000_000_000), 240_000_000);
  assert.equal(calculateInheritanceGiftTax(3_000_000_000), 1_040_000_000);
  assert.equal(calculateInheritanceGiftTax(5_000_000_000), 2_040_000_000);

  let previous = -Infinity;
  for (let base = 0; base <= 10_000_000_000; base += 123_456_789) {
    const tax = calculateInheritanceGiftTax(base);
    assert.ok(tax >= previous);
    previous = tax;
  }

  // 구간 경계에서 바로 아래 구간의 공제액이 차액을 메워 세액이 연속된다
  for (const [i, b] of INHERITANCE_TAX_BRACKETS.entries()) {
    if (i === 0) continue;
    const prev = INHERITANCE_TAX_BRACKETS[i - 1];
    assert.ok(Math.abs(calculateInheritanceGiftTax(b.min) - (b.min * b.rate - b.deduction)) < 1e-3);
    assert.ok(Math.abs(calculateInheritanceGiftTax(b.min) - (b.min * prev.rate - prev.deduction)) < 1e-3);
  }
});

test("증여재산공제와 관계 라벨은 같은 관계 목록을 공유한다", () => {
  assert.deepEqual(Object.keys(GIFT_DEDUCTIONS).sort(), Object.keys(DONOR_RELATION_LABELS).sort());
  assert.equal(GIFT_DEDUCTIONS.spouse, 600_000_000);
  assert.equal(GIFT_DEDUCTIONS.adultChild, 50_000_000);
  assert.equal(GIFT_DEDUCTIONS.minorChild, 20_000_000);
  assert.equal(GIFT_DEDUCTIONS.grandparent, 50_000_000);
  assert.equal(GIFT_DEDUCTIONS.otherRelative, 10_000_000);
});

const INHERITANCE_BASE = {
  debts: 0,
  funeralCosts: 0,
  hasSpouse: false,
  spouseInheritance: 0,
  numChildren: 0,
  useItemizedDeduction: false,
  isGenerationSkipping: false,
  isMinorOver20B: false,
};

test("일괄공제 5억을 적용한 상속세는 산출세액에서 신고세액공제 3%를 뺀 금액이다", () => {
  const r = calculateInheritanceTax({ ...INHERITANCE_BASE, totalAssets: 1_000_000_000 });
  assert.equal(r.grossEstate, 1_000_000_000);
  assert.equal(r.deductions, 0);
  assert.equal(r.taxableAmount, 1_000_000_000);
  assert.equal(r.totalDeduction, 500_000_000);
  assert.equal(r.taxBase, 500_000_000);
  assert.equal(r.calculatedTax, 90_000_000);
  assert.equal(r.filingDeduction, 2_700_000);
  assert.equal(r.finalTax, 87_300_000);
  assert.equal(r.effectiveRate, 8.7);
});

test("배우자공제는 최소 5억·최대 30억이며 과세가액을 넘지 않는다", () => {
  const r = calculateInheritanceTax({
    ...INHERITANCE_BASE,
    totalAssets: 3_000_000_000,
    hasSpouse: true,
    spouseInheritance: 1_500_000_000,
    numChildren: 2,
  });
  assert.equal(r.totalDeduction, 2_000_000_000);
  assert.equal(r.taxBase, 1_000_000_000);
  assert.equal(r.calculatedTax, 240_000_000);
  assert.equal(r.finalTax, 232_800_000);
  assert.equal(r.effectiveRate, 7.8);

  const small = calculateInheritanceTax({ ...INHERITANCE_BASE, totalAssets: 300_000_000, hasSpouse: true });
  // 배우자 상속액 0이어도 최소 5억이지만 과세가액 3억으로 제한된다
  assert.equal(small.totalDeduction, 800_000_000);
  assert.equal(small.taxBase, 0);
  assert.equal(small.finalTax, 0);
  assert.equal(small.effectiveRate, 0);
});

test("세대생략 할증 30%(미성년 20억 초과 40%)는 산출세액에 더해진 후 신고세액공제를 적용한다", () => {
  const base = { ...INHERITANCE_BASE, totalAssets: 3_000_000_000, hasSpouse: true, spouseInheritance: 1_500_000_000, numChildren: 2 };
  const skip = calculateInheritanceTax({ ...base, isGenerationSkipping: true });
  assert.equal(skip.generationSkippingSurcharge, 72_000_000);
  assert.equal(skip.filingDeduction, 9_360_000);
  assert.equal(skip.finalTax, 302_640_000);

  const minor = calculateInheritanceTax({ ...base, isGenerationSkipping: true, isMinorOver20B: true });
  assert.equal(minor.generationSkippingSurcharge, 96_000_000);
  assert.equal(minor.finalTax, 325_920_000);
  assert.ok(skip.finalTax < minor.finalTax);
});

test("항목별 공제는 기본 2억 + 자녀 1인당 5천만원이며 일괄공제 5억보다 작으면 일괄공제를 쓴다", () => {
  const itemized = calculateInheritanceTax({ ...INHERITANCE_BASE, totalAssets: 1_000_000_000, numChildren: 4, useItemizedDeduction: true });
  assert.equal(itemized.totalDeduction, 400_000_000);
  const lumpSum = calculateInheritanceTax({ ...INHERITANCE_BASE, totalAssets: 1_000_000_000, numChildren: 4 });
  assert.equal(lumpSum.totalDeduction, 500_000_000);
  assert.ok(itemized.finalTax > lumpSum.finalTax);
});

// ── 실업급여 ──────────────────────────────────────────────────────────────────

function unemployment(separationDate, birthDate, extra = {}) {
  return calculateUnemployment({
    separationDate,
    birthDate,
    isDisabled: false,
    insuranceYears: 3,
    threeMonthWages: 9_100_000,
    dailyWorkHours: 8,
    ...extra,
  });
}

test("구직급여일액은 평균임금의 60%이며 하한액보다 작으면 하한액을 적용한다", () => {
  const r = unemployment("2026-03-31", "1990-05-10");
  assert.equal(r.avgDailyWage, 100_000);
  assert.equal(r.rawDailyBenefit, 60_000);
  // 2026년: 최저임금 10,320 × 80% × 8시간
  assert.equal(r.dailyMin, 66_048);
  assert.equal(r.dailyMax, 68_100);
  assert.equal(r.dailyBenefit, 66_048);
  assert.equal(r.appliedCap, "min");
  assert.equal(r.ageGroup, "under50");
  assert.equal(r.servicePeriod, "3to5");
  assert.equal(r.benefitDays, 180);
  assert.equal(r.totalBenefit, 11_888_640);
  assert.equal(r.monthlyBenefit, 1_981_440);
});

test("상한액·하한액 범위 안의 구직급여일액은 그대로 사용하고 상한을 넘으면 상한액을 적용한다", () => {
  const none = unemployment("2026-03-31", "1990-05-10", { threeMonthWages: 10_200_000 });
  assert.equal(none.rawDailyBenefit, 67_253);
  assert.equal(none.appliedCap, "none");
  assert.equal(none.dailyBenefit, 67_253);

  const max = unemployment("2026-03-31", "1990-05-10", { threeMonthWages: 30_000_000 });
  assert.equal(max.rawDailyBenefit, 197_802);
  assert.equal(max.appliedCap, "max");
  assert.equal(max.dailyBenefit, 68_100);
});

test("2025년 퇴직자는 2025년 상·하한액을 적용한다", () => {
  const r = unemployment("2025-06-30", "1990-05-10");
  assert.equal(r.dailyMax, 66_000);
  assert.equal(r.dailyMin, 64_192);
});

test("소정근로시간이 8시간 미만이면 하한액을 시간 비율로 줄이고 8시간을 넘으면 8시간 기준을 유지한다", () => {
  assert.equal(unemployment("2026-03-31", "1990-05-10", { dailyWorkHours: 4 }).dailyMin, 33_024);
  assert.equal(unemployment("2026-03-31", "1990-05-10", { dailyWorkHours: 6 }).dailyMin, 49_536);
  assert.equal(unemployment("2026-03-31", "1990-05-10", { dailyWorkHours: 12 }).dailyMin, 66_048);
});

test("50세 이상 또는 장애인은 가입기간 구간별 소정급여일수가 더 길다", () => {
  const over50 = unemployment("2026-03-31", "1976-03-31");
  assert.equal(over50.ageGroup, "over50OrDisabled");
  assert.equal(over50.benefitDays, 210);
  // 생일이 지나지 않았으면 49세로 본다
  assert.equal(unemployment("2026-03-31", "1976-04-01").ageGroup, "under50");
  const disabled = unemployment("2026-03-31", "1990-05-10", { isDisabled: true });
  assert.equal(disabled.ageGroup, "over50OrDisabled");
  assert.equal(disabled.benefitDays, 210);
});

test("가입기간 구간은 1·3·5·10년 경계에서 바뀌고 소정급여일수 표와 일치한다", () => {
  assert.equal(getServicePeriod(0), "under1");
  assert.equal(getServicePeriod(0.9), "under1");
  assert.equal(getServicePeriod(1), "1to3");
  assert.equal(getServicePeriod(3), "3to5");
  assert.equal(getServicePeriod(5), "5to10");
  assert.equal(getServicePeriod(10), "over10");

  const yearsByPeriod = { under1: 0.5, "1to3": 1, "3to5": 3, "5to10": 5, over10: 10 };
  for (const [period, years] of Object.entries(yearsByPeriod)) {
    const under50 = unemployment("2026-03-31", "1990-05-10", { insuranceYears: years });
    const over50 = unemployment("2026-03-31", "1976-03-31", { insuranceYears: years });
    assert.equal(under50.servicePeriod, period);
    assert.equal(over50.servicePeriod, period);
    assert.equal(under50.benefitDays, BENEFIT_DAYS[period].under50);
    assert.equal(over50.benefitDays, BENEFIT_DAYS[period].over50OrDisabled);
    assert.ok(over50.benefitDays >= under50.benefitDays);
    assert.equal(over50.totalBenefit, over50.dailyBenefit * over50.benefitDays);
  }
  assert.equal(unemployment("2026-03-31", "1990-05-10", { insuranceYears: 10 }).benefitDays, 240);
});

// ── 소득 변화 시뮬레이션 ──────────────────────────────────────────────────────

const DEVELOPER = EXPENSE_RATES.find((e) => e.code === "940909");

function simulate(rangeMin, rangeMax, step, dependents = 1) {
  return simulateTaxByRevenue({
    industryCode: DEVELOPER.code,
    simpleRate: DEVELOPER.simpleRate,
    standardRate: DEVELOPER.standardRate,
    threshold: DEVELOPER.threshold,
    dependents,
    revenueMin: rangeMin,
    revenueMax: rangeMax,
    step,
  });
}

test("시뮬레이션은 범위 안에서 step 간격의 소득점을 오름차순으로 만든다", () => {
  const points = simulate(1000, 15000, 1000);
  assert.equal(points.length, 15);
  assert.deepEqual(points.map((p) => p.revenue), Array.from({ length: 15 }, (_, i) => 1000 * (i + 1)));
  assert.ok(simulate(1000, 15000, 700).at(-1).revenue <= 15000);
  assert.equal(simulate(1000, 1000, 100).length, 1);
  assert.equal(simulate(2000, 1000, 100).length, 0);
});

test("단순경비율 구간(기준금액 미만)은 환급, 기준금액 이상은 표준경비율로 납부 세액이 늘어난다", () => {
  const [low] = simulate(2000, 2000, 100);
  assert.equal(low.taxableIncome, 4_997_896);
  assert.equal(low.bracketRate, 6);
  near(low.totalTax, 323_264.28);
  near(low.refundOrPayment, 336_735.72);
  assert.equal(low.isRefund, true);
  assert.equal(low.effectiveRate, 1.62);

  const [high] = simulate(10_000, 10_000, 100);
  assert.equal(high.taxableIncome, 79_538_200);
  assert.equal(high.bracketRate, 24);
  near(high.totalTax, 14_368_842.64);
  near(high.refundOrPayment, -11_068_842.64);
  assert.equal(high.isRefund, false);
  assert.equal(high.effectiveRate, 14.37);
});

test("소득이 늘면 결정세액과 실효세율은 단조 증가하고 부양가족이 많으면 세액은 줄어든다", () => {
  const points = simulate(1000, 15_000, 500);
  for (let i = 1; i < points.length; i++) {
    assert.ok(points[i].totalTax >= points[i - 1].totalTax);
    assert.ok(points[i].effectiveRate >= points[i - 1].effectiveRate);
    assert.ok(points[i].taxableIncome >= points[i - 1].taxableIncome);
  }
  for (const p of points) {
    assert.ok(p.totalTax >= 0);
    assert.equal(p.isRefund, p.refundOrPayment >= 0);
    // 적용 구간 세율은 과세표준이 속한 종합소득세 세율표 구간과 일치한다
    const bracket = TAX_BRACKETS_2025.find((b) => p.taxableIncome > b.min && p.taxableIncome <= b.max);
    assert.equal(p.bracketRate, bracket.rate * 100);
  }

  const one = simulate(10_000, 10_000, 100, 1)[0];
  const three = simulate(10_000, 10_000, 100, 3)[0];
  assert.ok(three.totalTax < one.totalTax);
  assert.ok(three.taxableIncome < one.taxableIncome);
});

// ── 복리 적금 이자 ────────────────────────────────────────────────────────────

function compound(extra) {
  return calculateCompoundInterest({
    principal: 12_000_000,
    monthlyDeposit: 0,
    annualRate: 5,
    months: 2,
    compoundFrequency: "monthly",
    taxType: "taxFree",
    ...extra,
  });
}

test("월복리는 매월 잔고에 연이율/12를 반올림해 더하고 만기 잔고는 원본 + 세전 이자다", () => {
  const r = compound();
  assert.equal(r.totalDeposit, 12_000_000);
  assert.equal(r.totalInterestBeforeTax, 100_208);
  assert.equal(r.tax, 0);
  assert.equal(r.totalInterestAfterTax, 100_208);
  assert.equal(r.finalAmount, 12_100_208);
  assert.equal(r.effectiveRate, 0.84);
  assert.equal(r.simpleInterestTotal, 100_000);
  assert.equal(r.compoundAdvantage, 208);
  assert.equal(r.realFinalAmount, undefined);
  assert.equal(r.realEffectiveRate, undefined);
  assert.deepEqual(r.monthlyBreakdown, [
    { month: 1, deposit: 12_000_000, interest: 50_000, balance: 12_050_000 },
    { month: 2, deposit: 12_000_000, interest: 100_208, balance: 12_100_208 },
  ]);
});

test("과세 유형별 세율을 세전 이자에 적용해 세후 수령액을 구한다", () => {
  const normal = compound({ taxType: "normal" });
  assert.equal(normal.tax, 15_432);
  assert.equal(normal.totalInterestAfterTax, 84_776);
  assert.equal(normal.finalAmount, 12_084_776);
  assert.equal(normal.effectiveRate, 0.71);
  assert.equal(normal.simpleInterestTotal, 84_600);
  assert.equal(normal.compoundAdvantage, 176);

  const preferential = compound({ taxType: "preferential" });
  assert.equal(preferential.tax, 9_520);
  assert.equal(INTEREST_TAX_RATES.normal, 0.154);
  assert.equal(INTEREST_TAX_RATES.preferential, 0.095);
  assert.equal(INTEREST_TAX_RATES.taxFree, 0);
  assert.ok(compound().finalAmount > preferential.finalAmount && preferential.finalAmount > normal.finalAmount);
});

test("복리 주기가 길수록 같은 기간의 이자는 줄어든다", () => {
  assert.equal(COMPOUND_PERIODS_PER_YEAR.monthly, 12);
  assert.equal(COMPOUND_PERIODS_PER_YEAR.quarterly, 4);
  assert.equal(COMPOUND_PERIODS_PER_YEAR.semiannual, 2);
  assert.equal(COMPOUND_PERIODS_PER_YEAR.annual, 1);

  const year = (compoundFrequency) => compound({ months: 12, compoundFrequency });
  assert.equal(year("monthly").totalInterestBeforeTax, 613_944);
  assert.equal(year("semiannual").totalInterestBeforeTax, 607_500);
  assert.equal(year("annual").totalInterestBeforeTax, 600_000);
  // 분기복리: 12,000,000 × 5% / 4 = 150,000이 3개월째 한 번 적용된다
  assert.equal(compound({ months: 3, compoundFrequency: "quarterly" }).totalInterestBeforeTax, 150_000);
  assert.equal(compound({ months: 2, compoundFrequency: "quarterly" }).totalInterestBeforeTax, 0);
});

test("월 적립액은 매월 초에 더해지고 단리 비교는 평균 거기간으로 계산한다", () => {
  const r = compound({ principal: 0, monthlyDeposit: 1_000_000, annualRate: 12, months: 3 });
  assert.equal(r.totalDeposit, 3_000_000);
  assert.equal(r.totalInterestBeforeTax, 60_401);
  assert.equal(r.finalAmount, 3_060_401);
  assert.equal(r.simpleInterestTotal, 20_000);
  assert.equal(r.compoundAdvantage, 40_401);
  assert.deepEqual(r.monthlyBreakdown.map((m) => m.deposit), [1_000_000, 2_000_000, 3_000_000]);
  assert.deepEqual(r.monthlyBreakdown.map((m) => m.interest), [10_000, 30_100, 60_401]);
  assert.deepEqual(r.monthlyBreakdown.map((m) => m.balance), [1_010_000, 2_030_100, 3_060_401]);

  const zero = compound({ principal: 0, monthlyDeposit: 1_000_000, annualRate: 0, months: 3 });
  assert.equal(zero.totalInterestBeforeTax, 0);
  assert.equal(zero.finalAmount, 3_000_000);
  assert.equal(zero.effectiveRate, 0);
});

test("인플레이션율을 넣으면 실질 가치와 실질 수익률을 함께 돌려준다", () => {
  const r = compound({ inflationRate: 2 });
  assert.equal(r.realFinalAmount, 12_060_338);
  assert.ok(r.realFinalAmount < r.finalAmount);
  assert.equal(r.realEffectiveRate, 0.5);
  assert.ok(r.realEffectiveRate < r.effectiveRate);
  assert.equal(compound({ inflationRate: 0 }).realFinalAmount, undefined);
  assert.equal(compound({ inflationRate: -1 }).realFinalAmount, undefined);
});

test("복리 계산 결과의 항목은 서로 더하고 뺀 값으로 일치한다", () => {
  const r = compound({
    principal: 5_000_000,
    monthlyDeposit: 300_000,
    annualRate: 3.5,
    months: 36,
    compoundFrequency: "quarterly",
    taxType: "normal",
    inflationRate: 2.1,
  });
  assert.equal(r.totalDeposit, 5_000_000 + 300_000 * 36);
  assert.equal(r.tax, Math.round(r.totalInterestBeforeTax * INTEREST_TAX_RATES.normal));
  assert.equal(r.totalInterestAfterTax, r.totalInterestBeforeTax - r.tax);
  assert.equal(r.finalAmount, r.totalDeposit + r.totalInterestAfterTax);
  assert.equal(r.compoundAdvantage, r.totalInterestAfterTax - r.simpleInterestTotal);
  assert.equal(r.monthlyBreakdown.length, 36);
  assert.equal(r.monthlyBreakdown.at(-1).month, 36);
  assert.equal(r.monthlyBreakdown.at(-1).balance, r.totalDeposit + r.totalInterestBeforeTax);
  assert.equal(r.monthlyBreakdown.at(-1).deposit, r.totalDeposit);
  assert.equal(r.monthlyBreakdown.at(-1).interest, r.totalInterestBeforeTax);
  for (let i = 1; i < r.monthlyBreakdown.length; i++) {
    assert.ok(r.monthlyBreakdown[i].interest >= r.monthlyBreakdown[i - 1].interest);
    assert.ok(r.monthlyBreakdown[i].deposit > r.monthlyBreakdown[i - 1].deposit);
    assert.ok(r.monthlyBreakdown[i].balance > r.monthlyBreakdown[i - 1].balance);
  }
  assert.ok(r.realFinalAmount < r.finalAmount);
  assert.ok(r.realEffectiveRate < r.effectiveRate);
});

// ── 4대보험 요율 ──────────────────────────────────────────────────────────────

test("4대보험 요율은 본인과 사업주 보험료율의 합이 총 보험료율과 일치한다", () => {
  const ins = INSURANCE_RATES_2026;
  assert.equal(ins.nationalPension.employee + ins.nationalPension.employer, ins.nationalPension.total);
  assert.equal(ins.healthInsurance.employee + ins.healthInsurance.employer, ins.healthInsurance.total);
  assert.equal(ins.employmentInsurance.employee + ins.employmentInsurance.employer, ins.employmentInsurance.total);
  assert.ok(ins.nationalPension.lowerLimit < ins.nationalPension.upperLimit);
  assert.ok(ins.longTermCare.rateOfHealth > 0 && ins.longTermCare.rateOfHealth < 1);
});

test("월급 300만원 직장가입자의 4대보험료는 요율을 각 항목에 적용해 원 단위로 반올림한 값이다", () => {
  const ins = INSURANCE_RATES_2026;
  const salary = 3_000_000;
  const pension = Math.round(salary * ins.nationalPension.employee);
  const health = Math.round(salary * ins.healthInsurance.employee);
  const ltc = Math.round(health * ins.longTermCare.rateOfHealth);
  const employment = Math.round(salary * ins.employmentInsurance.employee);
  assert.equal(pension, 142_500);
  assert.equal(health, 107_850);
  // 107,850 × 13.14% = 14,171.49
  assert.equal(ltc, 14_171);
  assert.equal(employment, 27_000);
  assert.equal(pension + health + ltc + employment, 291_521);

  // 국민연금 보험료는 소득 상하한으로 잘린 기준소득월액에 부과된다
  assert.equal(Math.round(ins.nationalPension.upperLimit * ins.nationalPension.employee), 302_575);
  assert.equal(Math.round(ins.nationalPension.lowerLimit * ins.nationalPension.employee), 19_000);
});

// ── 세금 달력 ────────────────────────────────────────────────────────────────

test("세금 달력은 월·일 오름차순이고 모든 일정이 유효한 카테고리와 필드를 가진다", () => {
  // 12개월 각 1건 + 1월·5월·7월에 추가 1건씩
  assert.equal(TAX_CALENDAR.length, 15);
  const keys = new Set();
  for (const e of TAX_CALENDAR) {
    assert.ok(Number.isInteger(e.month) && e.month >= 1 && e.month <= 12, `${e.title}: month`);
    assert.ok(Number.isInteger(e.day) && e.day >= 1 && e.day <= 31, `${e.title}: day`);
    if (e.endDay !== undefined) {
      assert.ok(Number.isInteger(e.endDay) && e.endDay >= e.day && e.endDay <= 31, `${e.title}: endDay`);
    }
    for (const text of [e.title, e.description, e.target]) {
      assert.ok(typeof text === "string" && text.length > 0, `${e.title}: text`);
    }
    assert.ok(Object.hasOwn(CATEGORY_LABELS, e.category), `${e.title}: category`);
    assert.ok(CATEGORY_COLORS[e.category].length > 0, `${e.title}: color`);
    const key = `${e.month}/${e.day}/${e.title}`;
    assert.ok(!keys.has(key), `duplicate ${key}`);
    keys.add(key);
  }

  const dates = TAX_CALENDAR.map((e) => [e.month, e.day]);
  const sorted = [...dates].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  assert.deepEqual(dates, sorted);
  for (let m = 1; m <= 12; m++) {
    assert.ok(TAX_CALENDAR.some((e) => e.month === m), `month ${m} has no event`);
  }
  assert.deepEqual(Object.keys(CATEGORY_LABELS).sort(), Object.keys(CATEGORY_COLORS).sort());
  assert.equal(Object.keys(CATEGORY_LABELS).length, 5);
});

test("5월 종합소득세 확정신고와 1월 부가세 확정신고 일정이 포함되어 있다", () => {
  const incomeMay = TAX_CALENDAR.find((e) => e.month === 5 && e.title.startsWith("종합소득세 확정신고"));
  assert.deepEqual(
    { day: incomeMay.day, endDay: incomeMay.endDay, category: incomeMay.category },
    { day: 1, endDay: 31, category: "income" }
  );
  const vatJan = TAX_CALENDAR.filter((e) => e.month === 1 && e.category === "vat");
  assert.equal(vatJan.length, 2);
  assert.ok(vatJan.every((e) => e.endDay === 25));
});
