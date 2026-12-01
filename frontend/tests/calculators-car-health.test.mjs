import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";

// 계산기 lib는 서로를 `@/` 별칭으로(확장자 없이) 참조하는데 Node는 둘 다 해석하지
// 못하므로, 테스트 프로세스 안에서 `@/x` → `src/x.ts`로 바꿔 주는 resolve 훅을 단다.
const SRC_ROOT = new URL("../src/", import.meta.url).href;
await register(
  `data:text/javascript,${encodeURIComponent(`
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
const SRC_ROOT = ${JSON.stringify(SRC_ROOT)};
const SUFFIXES = [".ts", "/index.ts"];
export function resolve(specifier, context, next) {
  if (!specifier.startsWith("@/")) return next(specifier, context);
  for (const suffix of SUFFIXES) {
    const url = SRC_ROOT + specifier.slice(2) + suffix;
    if (existsSync(fileURLToPath(url))) {
      return { url, format: "module-typescript", shortCircuit: true };
    }
  }
  return next(specifier, context);
}
`)}`,
  import.meta.url,
);

const { calculateCarTax } = await import("../src/domains/calculators/lib/calculators/car/car-tax.ts");
const { calculateCarPoor } = await import("../src/domains/calculators/lib/calculators/car/car-poor.ts");
const { calculateEvCompare } = await import("../src/domains/calculators/lib/calculators/car/ev-compare.ts");
const { calculateLoanVsLease } = await import("../src/domains/calculators/lib/calculators/car/loan-vs-lease.ts");
const { calculateMaintenanceCost } = await import("../src/domains/calculators/lib/calculators/car/maintenance-cost.ts");
const { calculatePurchaseCost } = await import("../src/domains/calculators/lib/calculators/car/purchase-cost.ts");
const {
  validateDisplacement,
  validatePrice,
  validateMonthlyDistance,
  validateFuelEfficiency,
  validateFuelPrice,
} = await import("../src/domains/calculators/lib/data/car/validation.ts");
const { getAgeDiscountRate, getDefaultRepair } = await import("../src/domains/calculators/lib/data/car/constants.ts");

const { calculateBmi, generateWeightTable } = await import("../src/domains/calculators/lib/calculators/health/bmi.ts");
const { getBmiCategoryKR, getBmiCategoryWHO, getBmiRangeInfoKR } = await import("../src/domains/calculators/lib/data/health/bmi-ranges.ts");
const { calculateBmr } = await import("../src/domains/calculators/lib/calculators/health/bmr.ts");
const { calculateTdee, calculateGoalCalories } = await import("../src/domains/calculators/lib/calculators/health/tdee.ts");
const { calculateBodyFatBmi, calculateBodyFatNavy } = await import("../src/domains/calculators/lib/calculators/health/body-fat.ts");
const { getBodyFatCategory, getBodyFatLabel } = await import("../src/domains/calculators/lib/data/health/body-fat-ranges.ts");
const { calculateMacros } = await import("../src/domains/calculators/lib/calculators/health/macro.ts");
const { MACRO_PRESETS } = await import("../src/domains/calculators/lib/data/health/macro-presets.ts");
const { calculateWaist } = await import("../src/domains/calculators/lib/calculators/health/waist.ts");

// ==== 자동차 ====

test("자동차세: cc 기준 세율에 지방교육세 30%를 더해 연세액을 구한다", () => {
  const r = calculateCarTax({ vehicleType: "passenger", displacement: 2000, registrationYear: 2026, purpose: "non_business" }, 2026);
  assert.equal(r.baseTax, 2000 * 200);
  assert.equal(r.ageDiscountRate, 0);
  assert.equal(r.adjustedTax, 400000);
  assert.equal(r.educationTax, 120000);
  assert.equal(r.totalAnnual, 520000);

  // 1,600cc 이하는 cc당 140원, 1,601cc부터 200원
  assert.equal(calculateCarTax({ vehicleType: "passenger", displacement: 1600, registrationYear: 2026, purpose: "non_business" }).totalAnnual, 291200);
  assert.equal(calculateCarTax({ vehicleType: "passenger", displacement: 1601, registrationYear: 2026, purpose: "non_business" }).totalAnnual, 416260);
});

test("자동차세: 차령 3년부터 매년 5%p, 12년 이상은 50% 경감한다", () => {
  assert.equal(getAgeDiscountRate(2), 0);
  assert.equal(getAgeDiscountRate(3), 0.05);
  assert.equal(getAgeDiscountRate(12), 0.5);
  assert.equal(getAgeDiscountRate(20), 0.5);

  const age10 = calculateCarTax({ vehicleType: "passenger", displacement: 2000, registrationYear: 2016, purpose: "non_business" }, 2026);
  assert.equal(age10.ageDiscountRate, 0.4);
  assert.equal(age10.ageDiscountAmount, 160000);
  assert.equal(age10.adjustedTax, 240000);
  assert.equal(age10.educationTax, 72000);
  assert.equal(age10.totalAnnual, 312000);

  const age12 = calculateCarTax({ vehicleType: "passenger", displacement: 2000, registrationYear: 2014, purpose: "non_business" }, 2026);
  assert.equal(age12.ageDiscountRate, 0.5);
  assert.equal(age12.totalAnnual, 260000);

  assert.equal(calculateCarTax({ vehicleType: "passenger", displacement: 2000, registrationYear: 2024, purpose: "non_business" }, 2026).ageDiscountAmount, 0);
});

test("자동차세: 영업용은 별도 세율표(2,500cc 이하 cc당 19원)를 적용한다", () => {
  const r = calculateCarTax({ vehicleType: "passenger", displacement: 2000, registrationYear: 2026, purpose: "business" }, 2026);
  assert.equal(r.baseTax, 38000);
  assert.equal(r.totalAnnual, 49400);
});

test("자동차세: 전기차는 연 10만원 고정(교육세 3만원)이고 차령 경감이 없다", () => {
  const r = calculateCarTax({ vehicleType: "ev", displacement: 0, registrationYear: 2010, purpose: "non_business" }, 2026);
  assert.equal(r.baseTax, 100000);
  assert.equal(r.ageDiscountRate, 0);
  assert.equal(r.ageDiscountAmount, 0);
  assert.equal(r.adjustedTax, 100000);
  assert.equal(r.educationTax, 30000);
  assert.equal(r.totalAnnual, 130000);
});

test("자동차세: 연납 할인은 1·3·6·9월 네 가지이며 할인액 + 실납부액 = 연세액이다", () => {
  const r = calculateCarTax({ vehicleType: "passenger", displacement: 2000, registrationYear: 2026, purpose: "non_business" }, 2026);
  assert.deepEqual(r.prepayments.map((p) => p.month), [1, 3, 6, 9]);
  assert.deepEqual(r.prepayments.map((p) => p.discountRate), [0.0275, 0.0226, 0.0151, 0.0076]);
  assert.deepEqual(r.prepayments.map((p) => p.discountAmount), [14300, 11752, 7852, 3952]);
  assert.deepEqual(r.prepayments.map((p) => p.payAmount), [505700, 508248, 512148, 516048]);
  for (const p of r.prepayments) {
    assert.equal(p.discountAmount + p.payAmount, r.totalAnnual);
  }
});

test("카푸어: 월 할부금(PMT) + 유지비의 소득 대비 비율으로 위험도를 판정한다", () => {
  const r = calculateCarPoor({ monthlyIncome: 280, vehiclePrice: 2300, loanMonths: 60, loanRate: 5, monthlyMaintenance: 30 });
  assert.equal(r.monthlyLoanPayment, 434038);
  assert.equal(r.monthlyCarCost, 734038);
  assert.ok(Math.abs(r.incomeRatio - 26.2156) < 0.001);
  assert.equal(r.riskLevel, "caution");
  assert.equal(r.recommendedMaxPrice, 1558);

  // 소득 대비 20% 미만 안전 / 30% 미만 주의 / 40% 미만 위험 / 이상 카푸어
  assert.equal(calculateCarPoor({ monthlyIncome: 600, vehiclePrice: 3000, loanMonths: 60, loanRate: 5, monthlyMaintenance: 40 }).riskLevel, "safe");
  assert.equal(calculateCarPoor({ monthlyIncome: 250, vehiclePrice: 3000, loanMonths: 60, loanRate: 5, monthlyMaintenance: 30 }).riskLevel, "danger");
  assert.equal(calculateCarPoor({ monthlyIncome: 200, vehiclePrice: 3000, loanMonths: 84, loanRate: 7, monthlyMaintenance: 50 }).riskLevel, "car_poor");
  assert.equal(calculateCarPoor({ monthlyIncome: 600, vehiclePrice: 3000, loanMonths: 60, loanRate: 5, monthlyMaintenance: 40 }).recommendedMaxPrice, 4794);
});

test("카푸어: 무이자는 원금 균등상환이고, 유지비가 소득의 20%를 넘으면 추천 차량가는 0이다", () => {
  const zero = calculateCarPoor({ monthlyIncome: 500, vehiclePrice: 1200, loanMonths: 60, loanRate: 0, monthlyMaintenance: 10 });
  assert.equal(zero.monthlyLoanPayment, 200000);
  assert.equal(zero.monthlyCarCost, 300000);
  assert.equal(zero.incomeRatio, 6);
  assert.equal(zero.riskLevel, "safe");
  assert.equal(zero.recommendedMaxPrice, 5400);

  const noRoom = calculateCarPoor({ monthlyIncome: 200, vehiclePrice: 3000, loanMonths: 84, loanRate: 7, monthlyMaintenance: 50 });
  assert.equal(noRoom.monthlyLoanPayment, 452780);
  assert.equal(noRoom.recommendedMaxPrice, 0);
});

test("할부 vs 리스: 할부는 PMT, 리스는 평균잔액 기준 이자로 월 납입금을 구한다", () => {
  const r = calculateLoanVsLease({
    vehiclePrice: 3000,
    loan: { months: 60, rate: 5, downPayment: 300 },
    lease: { months: 48, deposit: 300, residualRate: 40, leaseRate: 6 },
  });
  assert.equal(r.loan.monthlyPayment, 509523);
  assert.equal(r.loan.totalPayment, 33571380);
  assert.equal(r.loan.ownership, true);
  assert.equal(r.lease.monthlyPayment, 380000);
  assert.equal(r.lease.totalPayment, 21240000);
  assert.equal(r.lease.ownership, false);
  assert.equal(r.difference, 12331380);
});

test("할부 vs 리스: 무이자 할부의 총 납입액은 차량 가격(선수금 포함)과 같다", () => {
  const r = calculateLoanVsLease({
    vehiclePrice: 3000,
    loan: { months: 60, rate: 0, downPayment: 300 },
    lease: { months: 48, deposit: 300, residualRate: 40, leaseRate: 0 },
  });
  assert.equal(r.loan.monthlyPayment, 450000);
  assert.equal(r.loan.totalPayment, 30000000);
  // 리스료율 0이면 이자가 없어 원금/개월만 남는다: (3,000 - 300 - 1,200)만원 / 48
  assert.equal(r.lease.monthlyPayment, 312500);
  assert.equal(r.difference, Math.abs(r.loan.totalPayment - r.lease.totalPayment));
});

test("EV 비교: 연간 유지비 = 연료비 + 자동차세 + 보험료 + 정비비, 손익분기점 = 올림(가격차 / 연간 절약액)", () => {
  const r = calculateEvCompare({
    ice: { fuelType: "gasoline", efficiency: 12, displacement: 2000, price: 2500 },
    ev: { efficiency: 5, price: 4700 },
    monthlyDistance: 1500,
    fuelPrice: 1740,
    electricityPrice: 347,
    years: 5,
  });
  assert.equal(r.iceAnnualMaintenance, 2610000 + 520000 + 600000 + 200000);
  assert.equal(r.iceAnnualMaintenance, 3930000);
  assert.equal(r.evAnnualMaintenance, 1249200 + 130000 + 600000 + 100000);
  assert.equal(r.evAnnualMaintenance, 2079200);
  assert.equal(r.annualSaving, 1850800);
  assert.equal(r.breakEvenYear, 12);
  assert.equal(r.yearlyComparison.length, 5);
  assert.deepEqual(r.yearlyComparison[0], { year: 1, iceCumulative: 28930000, evCumulative: 49079200 });
  assert.equal(r.yearlyComparison[4].iceCumulative, 44650000);
  assert.equal(r.yearlyComparison[4].evCumulative, 57396000);
});

test("EV 비교: 전기차가 구매가도 싸면 분기점 0년, 유지비 절약이 없으면 null", () => {
  const cheaperEv = calculateEvCompare({
    ice: { fuelType: "gasoline", efficiency: 12, displacement: 2000, price: 2500 },
    ev: { efficiency: 5, price: 2000 },
    monthlyDistance: 1500,
    fuelPrice: 1740,
    electricityPrice: 347,
    years: 3,
  });
  assert.equal(cheaperEv.breakEvenYear, 0);
  assert.equal(cheaperEv.yearlyComparison.length, 3);

  const expensiveEv = calculateEvCompare({
    ice: { fuelType: "diesel", efficiency: 14, displacement: 2000, price: 2500 },
    ev: { efficiency: 5, price: 4700 },
    monthlyDistance: 1500,
    fuelPrice: 1740,
    electricityPrice: 5000,
    years: 5,
  });
  assert.ok(expensiveEv.annualSaving < 0);
  assert.equal(expensiveEv.breakEvenYear, null);
});

test("유지비: 연료비·자동차세·보험료·정비비·주차비의 월액 합이 총 월 유지비다", () => {
  const r = calculateMaintenanceCost({
    vehicleType: "passenger",
    fuelType: "gasoline",
    fuelEfficiency: 12,
    monthlyDistance: 1000,
    fuelPrice: 1740,
    displacement: 2000,
    vehicleAge: 1,
    purpose: "non_business",
    annualInsurance: 60,
    driverAge: "30s",
    monthlyParking: 10,
    annualRepair: 20,
  });
  assert.equal(r.fuel.monthly, 145000);
  assert.equal(r.fuel.annual, 1740000);
  assert.equal(r.carTax.annual, 520000);
  assert.equal(r.carTax.monthly, 43333);
  assert.equal(r.insurance.monthly, 50000);
  assert.equal(r.repair.monthly, 16667);
  assert.equal(r.parking.monthly, 100000);
  assert.equal(r.totalMonthly, 355000);
  assert.equal(r.totalMonthly, r.fuel.monthly + r.carTax.monthly + r.insurance.monthly + r.repair.monthly + r.parking.monthly);
  assert.equal(r.totalAnnual, r.totalMonthly * 12);

  // 전기차는 연료 = km / 전비 × kWh 단가, 자동차세는 고정 13만원
  const ev = calculateMaintenanceCost({
    vehicleType: "ev",
    fuelType: "electric",
    fuelEfficiency: 5,
    monthlyDistance: 1000,
    fuelPrice: 347,
    displacement: 0,
    vehicleAge: 3,
    purpose: "non_business",
    annualInsurance: 60,
    driverAge: "30s",
    monthlyParking: 10,
    annualRepair: 10,
  });
  assert.equal(ev.fuel.monthly, 69400);
  assert.equal(ev.carTax.annual, 130000);
  assert.equal(ev.totalMonthly, 69400 + 10833 + 50000 + 8333 + 100000);
});

test("취득비용: 취득세 7% + 도시계약증권 매각 비용(할인율 5%) + 번호판 대금을 더한다", () => {
  const r = calculatePurchaseCost({
    price: 3000,
    vehicleType: "passenger",
    condition: "new",
    displacement: 2000,
    region: "seoul",
    discounts: [],
  });
  assert.equal(r.vehiclePrice, 30000000);
  assert.equal(r.acquisitionTaxBeforeDiscount, 2100000);
  assert.equal(r.discountAmount, 0);
  assert.equal(r.discountDescription, "");
  assert.equal(r.acquisitionTax, 2100000);
  assert.equal(r.bondGrossAmount, 3600000);
  assert.equal(r.bondCost, 180000);
  assert.equal(r.plateFee, 2000);
  assert.equal(r.totalCost, 32282000);

  // 부산은 2,000cc 이하 도시계약증권 면제
  const busan = calculatePurchaseCost({ price: 3000, vehicleType: "passenger", condition: "new", displacement: 2000, region: "busan", discounts: [] });
  assert.equal(busan.bondGrossAmount, 0);
  assert.equal(busan.bondCost, 0);
  assert.equal(busan.totalCost, 32102000);
});

test("취득비용: 경차·전기차·다자녀 감면은 상한이 있고 장애인·국가유공자는 전액 면제다", () => {
  const compact = calculatePurchaseCost({ price: 1200, vehicleType: "compact", condition: "new", displacement: 1000, region: "seoul", discounts: [] });
  assert.equal(compact.acquisitionTaxBeforeDiscount, 480000);
  assert.equal(compact.discountAmount, 480000);
  assert.equal(compact.acquisitionTax, 0);
  assert.match(compact.discountDescription, /경차/);

  const ev = calculatePurchaseCost({ price: 5000, vehicleType: "ev", condition: "new", displacement: 0, region: "seoul", discounts: [] });
  assert.equal(ev.acquisitionTaxBeforeDiscount, 3500000);
  assert.equal(ev.discountAmount, 1400000);
  assert.equal(ev.acquisitionTax, 2100000);

  const twoChildren = calculatePurchaseCost({ price: 3000, vehicleType: "passenger", condition: "new", displacement: 2000, region: "seoul", discounts: ["multi_child_2"] });
  assert.equal(twoChildren.discountAmount, 700000);
  assert.equal(twoChildren.acquisitionTax, 1400000);

  const disabled = calculatePurchaseCost({ price: 3000, vehicleType: "passenger", condition: "new", displacement: 2000, region: "seoul", discounts: ["disabled"] });
  assert.equal(disabled.discountAmount, 2100000);
  assert.equal(disabled.acquisitionTax, 0);
  assert.match(disabled.discountDescription, /장애인/);
});

test("자동차 입력 검증: 배기량·가격·주행거리·연비·유가가 범위를 벗어나면 안내 문구를 돌려준다", () => {
  assert.equal(validateDisplacement("passenger", 1000), null);
  assert.equal(validateDisplacement("passenger", 6000), null);
  assert.match(validateDisplacement("passenger", 999), /1,000~6,000cc/);
  assert.match(validateDisplacement("passenger", 6001), /1,000~6,000cc/);
  assert.equal(validateDisplacement("compact", 800), null);
  assert.ok(validateDisplacement("compact", 1500));
  assert.equal(validateDisplacement("ev", 99999), null);

  assert.equal(validatePrice(100), null);
  assert.equal(validatePrice(30000), null);
  assert.ok(validatePrice(99));
  assert.ok(validatePrice(30001));

  assert.equal(validateMonthlyDistance(100), null);
  assert.equal(validateMonthlyDistance(10000), null);
  assert.ok(validateMonthlyDistance(99));
  assert.ok(validateMonthlyDistance(10001));

  assert.equal(validateFuelEfficiency(1), null);
  assert.equal(validateFuelEfficiency(50), null);
  assert.ok(validateFuelEfficiency(0.5));
  assert.ok(validateFuelEfficiency(51));

  assert.equal(validateFuelPrice(100), null);
  assert.equal(validateFuelPrice(5000), null);
  assert.ok(validateFuelPrice(99));
  assert.ok(validateFuelPrice(5001));
});

test("기본 정비비: 차령 구간별 금액에 전기차는 절반을 적용한다", () => {
  assert.equal(getDefaultRepair(1, false), 20);
  assert.equal(getDefaultRepair(3, false), 20);
  assert.equal(getDefaultRepair(4, false), 40);
  assert.equal(getDefaultRepair(10, false), 60);
  assert.equal(getDefaultRepair(11, false), 80);
  assert.equal(getDefaultRepair(1, true), 10);
  assert.equal(getDefaultRepair(11, true), 40);
});

// ==== 건강 ====

test("BMI: 체중(kg) / 키(m)², 표준체중(BMI 22·Broca)과 차이를 함께 구한다", () => {
  const r = calculateBmi({ gender: "male", age: 30, heightCm: 170, weightKg: 70 });
  assert.equal(r.bmi, 24.22);
  assert.equal(r.categoryKR, "overweight");
  assert.equal(r.categoryWHO, "normal");
  assert.equal(r.standardWeightBmi22, 63.6);
  assert.equal(r.standardWeightBroca, 63.0);
  assert.equal(r.weightDiff, 6.4);

  const under = calculateBmi({ gender: "female", age: 30, heightCm: 165, weightKg: 50 });
  assert.equal(under.bmi, 18.37);
  assert.equal(under.categoryKR, "underweight");
  assert.equal(under.categoryWHO, "underweight");

  // 170cm 이상은 Broca 변형 (신장 - 100) × 0.9, 160cm 미만은 (신장 - 150) × 0.5 + 50
  assert.equal(calculateBmi({ gender: "male", age: 30, heightCm: 180, weightKg: 75 }).standardWeightBroca, 72.0);
  assert.equal(calculateBmi({ gender: "female", age: 30, heightCm: 155, weightKg: 50 }).standardWeightBroca, 52.5);
});

test("BMI 판정: 경계값(18.5·23·25·30·35)은 다음 단계에 속한다", () => {
  assert.equal(getBmiCategoryKR(18.49), "underweight");
  assert.equal(getBmiCategoryKR(18.5), "normal");
  assert.equal(getBmiCategoryKR(23), "overweight");
  assert.equal(getBmiCategoryKR(25), "obese1");
  assert.equal(getBmiCategoryKR(30), "obese2");
  assert.equal(getBmiCategoryKR(35), "obese3");
  assert.equal(getBmiCategoryWHO(24.99), "normal");
  assert.equal(getBmiCategoryWHO(25), "overweight");
  assert.equal(getBmiCategoryWHO(30), "obese1");
  assert.equal(getBmiRangeInfoKR(22).label, "정상");
  assert.equal(getBmiRangeInfoKR(24.22).category, "overweight");
});

test("BMI 체중 변화 표: 현재 체중 ±10kg을 2kg 간격으로, 20~300kg 범위로 자른다", () => {
  const rows = generateWeightTable({ gender: "male", age: 30, heightCm: 170, weightKg: 70 });
  assert.deepEqual(rows.map((r) => r.weight), [60, 62, 64, 66, 68, 70, 72, 74, 76, 78, 80]);
  assert.deepEqual(rows[0], { weight: 60, bmi: 20.76, categoryKR: "정상" });
  assert.equal(rows[10].bmi, 27.68);
  assert.equal(rows[10].categoryKR, "1단계 비만");

  assert.equal(generateWeightTable({ gender: "female", age: 30, heightCm: 165, weightKg: 25 })[0].weight, 20);
  // 상한은 300kg: 296kg부터 2kg 간격이면 300에서 끝나고, 295kg처럼 홀수 간격이면 299가 마지막
  assert.equal(generateWeightTable({ gender: "male", age: 30, heightCm: 170, weightKg: 296 }).at(-1).weight, 300);
  assert.equal(generateWeightTable({ gender: "male", age: 30, heightCm: 170, weightKg: 295 }).at(-1).weight, 299);
});

test("BMR: Mifflin-St Jeor와 Harris-Benedict를 성별 공식으로 계산한다", () => {
  const male = calculateBmr({ gender: "male", age: 30, heightCm: 170, weightKg: 70 });
  // 10×70 + 6.25×170 - 5×30 + 5 = 1617.5 → 1618
  assert.equal(male.mifflinStJeor, 1618);
  assert.equal(male.harrisBenedict, 1672);

  const female = calculateBmr({ gender: "female", age: 30, heightCm: 165, weightKg: 55 });
  // 10×55 + 6.25×165 - 5×30 - 161 = 1270.25 → 1270
  assert.equal(female.mifflinStJeor, 1270);
  assert.equal(female.harrisBenedict, 1337);
});

test("TDEE: BMR(Mifflin) × 활동계수, 목표 칼로리는 ±250/500 kcal에 남 1500·여 1200 하한", () => {
  const r = calculateTdee({ gender: "male", age: 30, heightCm: 170, weightKg: 70, activityLevel: "moderately_active" });
  assert.equal(r.tdee, 2508);
  assert.equal(r.tdee, r.tdeeByActivity.moderately_active);
  assert.deepEqual(r.tdeeByActivity, {
    sedentary: 1942,
    lightly_active: 2225,
    moderately_active: 2508,
    active: 2791,
    very_active: 3074,
  });
  assert.deepEqual(r.goalCalories, {
    lose_fast: 2008,
    lose_slow: 2258,
    maintain: 2508,
    gain_slow: 2758,
    gain_fast: 3008,
  });

  // 하한 적용: 여성 BMR 1027 × 1.2 = 1232 → 500 kcal 감량은 1200까지만
  const female = calculateTdee({ gender: "female", age: 30, heightCm: 150, weightKg: 40, activityLevel: "sedentary" });
  assert.equal(female.bmr.mifflinStJeor, 1027);
  assert.equal(female.tdee, 1232);
  assert.equal(female.goalCalories.lose_fast, 1200);
  assert.equal(female.goalCalories.lose_slow, 1200);
  assert.equal(calculateGoalCalories(1232, "male").lose_fast, 1500);

  // 알 수 없는 활동 수준은 보통 활동(1.55)으로 대체한다
  assert.equal(calculateTdee({ gender: "male", age: 30, heightCm: 170, weightKg: 70, activityLevel: "unknown" }).tdee, 2508);
});

test("체지방률: Deurenberg(BMI 기반)과 미 해군 공식으로 추정하고 체지방량·제지방량을 구한다", () => {
  const male = calculateBodyFatBmi({ gender: "male", age: 30, heightCm: 170, weightKg: 70 });
  // 1.2×24.22 + 0.23×30 - 10.8 - 5.4 = 19.77 → 19.8
  assert.equal(male.bodyFatPercent, 19.8);
  assert.equal(male.category, "average");
  assert.equal(male.fatMassKg, 13.9);
  assert.equal(male.leanMassKg, 56.1);

  const female = calculateBodyFatBmi({ gender: "female", age: 30, heightCm: 165, weightKg: 55 });
  assert.equal(female.bodyFatPercent, 25.7);
  assert.equal(female.category, "average");
  assert.equal(female.fatMassKg, 14.1);
  assert.equal(female.leanMassKg, 40.9);

  const navyMale = calculateBodyFatNavy({ gender: "male", heightCm: 170, neckCm: 37, waistCm: 80 }, 70);
  assert.equal(navyMale.bodyFatPercent, 14.6);
  assert.equal(navyMale.category, "fitness");
  assert.equal(navyMale.fatMassKg, 10.2);
  assert.equal(navyMale.leanMassKg, 59.8);

  const navyFemale = calculateBodyFatNavy({ gender: "female", heightCm: 165, neckCm: 33, waistCm: 70, hipCm: 95 }, 55);
  assert.equal(navyFemale.bodyFatPercent, 24.6);
  assert.equal(navyFemale.category, "fitness");
  assert.equal(navyFemale.fatMassKg, 13.5);
});

test("체지방률: 허리 ≤ 목이거나 여성의 엉덩이둘레가 없으면 미 해군 결과는 null, 범위 밖은 끝 단계로 판정", () => {
  assert.equal(calculateBodyFatNavy({ gender: "male", heightCm: 170, neckCm: 80, waistCm: 80 }, 70), null);
  assert.equal(calculateBodyFatNavy({ gender: "female", heightCm: 165, neckCm: 33, waistCm: 70 }, 55), null);

  assert.equal(getBodyFatCategory(14, "male"), "fitness");
  assert.equal(getBodyFatCategory(25, "male"), "obese");
  assert.equal(getBodyFatCategory(32, "female"), "obese");
  assert.equal(getBodyFatCategory(1, "male"), "essential");
  assert.equal(getBodyFatCategory(100, "male"), "obese");
  assert.equal(getBodyFatLabel("athlete"), "운동선수");
});

test("매크로: 비율로 kcal를 나누고 탄수화물·단백질 4 kcal/g, 지방 9 kcal/g으로 환산한다", () => {
  assert.deepEqual(calculateMacros(2508, "balanced"), {
    carbGrams: 314,
    proteinGrams: 157,
    fatGrams: 70,
    carbKcal: 1254,
    proteinKcal: 627,
    fatKcal: 627,
  });
  assert.deepEqual(calculateMacros(2000, "keto"), {
    carbGrams: 25,
    proteinGrams: 125,
    fatGrams: 156,
    carbKcal: 100,
    proteinKcal: 500,
    fatKcal: 1400,
  });
  const highProtein = calculateMacros(2508, "high_protein");
  assert.deepEqual([highProtein.carbKcal, highProtein.proteinKcal, highProtein.fatKcal], [1003, 878, 627]);

  for (const preset of MACRO_PRESETS) {
    const m = calculateMacros(2508, preset.key);
    assert.ok(Math.abs(m.carbKcal + m.proteinKcal + m.fatKcal - 2508) <= 1);
    assert.equal(m.carbGrams, Math.round(m.carbKcal / 4));
    assert.equal(m.proteinGrams, Math.round(m.proteinKcal / 4));
    assert.equal(m.fatGrams, Math.round(m.fatKcal / 9));
  }

  // 알 수 없는 처방은 일반 균형으로 대체한다
  assert.deepEqual(calculateMacros(2508, "unknown"), calculateMacros(2508, "balanced"));
});

test("허리둘레: 복부비만은 남 90·여 85cm 이상, WHtR 0.5 이상은 위험, WHR은 성별 임계값으로 판정", () => {
  assert.equal(calculateWaist({ gender: "male", heightCm: 170, waistCm: 90 }).isAbdominalObesity, true);
  assert.equal(calculateWaist({ gender: "male", heightCm: 170, waistCm: 89.9 }).isAbdominalObesity, false);
  assert.equal(calculateWaist({ gender: "female", heightCm: 160, waistCm: 85 }).isAbdominalObesity, true);
  assert.equal(calculateWaist({ gender: "female", heightCm: 160, waistCm: 84 }).isAbdominalObesity, false);

  assert.equal(calculateWaist({ gender: "male", heightCm: 170, waistCm: 85 }).whtr, 0.5);
  assert.equal(calculateWaist({ gender: "male", heightCm: 170, waistCm: 85 }).whtrRisk, "위험");
  assert.equal(calculateWaist({ gender: "male", heightCm: 170, waistCm: 84 }).whtr, 0.494);
  assert.equal(calculateWaist({ gender: "male", heightCm: 170, waistCm: 84 }).whtrRisk, "정상");

  assert.equal(calculateWaist({ gender: "male", heightCm: 170, waistCm: 90, hipCm: 90 }).whrRisk, "높은 위험");
  assert.equal(calculateWaist({ gender: "male", heightCm: 170, waistCm: 90, hipCm: 95 }).whrRisk, "중간 위험");
  assert.equal(calculateWaist({ gender: "male", heightCm: 170, waistCm: 80, hipCm: 100 }).whrRisk, "낮은 위험");
  assert.equal(calculateWaist({ gender: "female", heightCm: 160, waistCm: 85, hipCm: 100 }).whrRisk, "높은 위험");
  assert.equal(calculateWaist({ gender: "female", heightCm: 160, waistCm: 80, hipCm: 100 }).whrRisk, "중간 위험");
  assert.equal(calculateWaist({ gender: "female", heightCm: 160, waistCm: 78, hipCm: 100 }).whrRisk, "낮은 위험");

  const noHip = calculateWaist({ gender: "male", heightCm: 170, waistCm: 80 });
  assert.equal(noHip.whr, undefined);
  assert.equal(noHip.whrRisk, undefined);
});
