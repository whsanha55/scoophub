import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

// 계산기 lib는 Next 경로 별칭(@/)과 확장자 없는 상대 import("./random")를 쓴다.
// node --experimental-strip-types는 둘 다 해석하지 못하므로 resolve 훅으로 src/ 아래 .ts 파일에 연결한다.
const SRC_ROOT = new URL("../src/", import.meta.url);
const HAS_EXTENSION = /\.[cm]?[jt]sx?$/;

function resolveFirst(candidates, context, nextResolve) {
  let lastError;
  for (const candidate of candidates) {
    try {
      return nextResolve(candidate, context);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const base = new URL(specifier.slice(2), SRC_ROOT).href;
      return resolveFirst([`${base}.ts`, `${base}.tsx`, `${base}/index.ts`], context, nextResolve);
    }
    if (specifier.startsWith(".") && !HAS_EXTENSION.test(specifier)) {
      return resolveFirst([`${specifier}.ts`, `${specifier}.tsx`, `${specifier}/index.ts`], context, nextResolve);
    }
    return nextResolve(specifier, context);
  },
});

const {
  calculateAllMethods,
  calculateBullet,
  calculateEqualPayment,
  calculateEqualPrincipal,
} = await import("../src/domains/calculators/lib/calculators/loan/loan.ts");
const { calculateDSR } = await import("../src/domains/calculators/lib/calculators/loan/dsr.ts");
const { calculatePrepaymentFee } = await import("../src/domains/calculators/lib/calculators/loan/prepayment.ts");
const { calculateRefinance } = await import("../src/domains/calculators/lib/calculators/loan/refinance.ts");
const { calculateStandardMonthly, calculateSixPlusSixMonthly, calculateLeavePay, calculateLeaveResult } =
  await import("../src/domains/calculators/lib/calculators/baby/calculate-leave.ts");
const {
  calculateParentalAllowance,
  calculateChildAllowance,
  calculateFirstMeetVoucher,
  calculateLocalBenefit,
  calculateTotalBenefits,
} = await import("../src/domains/calculators/lib/calculators/baby/calculate-benefits.ts");
const { countChars } = await import("../src/domains/calculators/lib/tools/char-count.ts");
const { daysUntil, formatDDay, dateFromOffset, formatDateKorean, parseLocalDate, toDateString } =
  await import("../src/domains/calculators/lib/tools/d-day.ts");
const { generateLotto } = await import("../src/domains/calculators/lib/tools/lotto.ts");
const { DEFAULT_PASSWORD_OPTIONS, generatePassword, passwordStrength } =
  await import("../src/domains/calculators/lib/tools/password.ts");
const { secureRandomInt, secureShuffle } = await import("../src/domains/calculators/lib/tools/random.ts");

// ---------------------------------------------------------------------------
// 대출: 상환방식 (loan.ts)
// ---------------------------------------------------------------------------

test("만기일시상환은 매달 이자만 내고 마지막 달에 원금을 더해 상환한다", () => {
  const zero = calculateBullet(10_000, 0, 1);
  assert.equal(zero.totalInterest, 0);
  assert.equal(zero.totalPayment, 100_000_000);
  assert.equal(zero.monthlyPaymentFirst, 0);
  assert.equal(zero.monthlyPaymentLast, 100_000_000);

  const bullet = calculateBullet(10_000, 12, 1);
  assert.equal(bullet.method, "bullet");
  assert.equal(bullet.schedule.length, 12);
  assert.equal(bullet.monthlyPaymentFirst, 1_000_000);
  assert.equal(bullet.monthlyPaymentLast, 101_000_000);
  assert.equal(bullet.totalInterest, 12_000_000);
  assert.equal(bullet.totalPayment, 112_000_000);
  assert.deepEqual(
    bullet.schedule.map((row) => row.remainingBalance),
    [...Array(11).fill(100_000_000), 0],
  );
});

test("원금균등상환은 매달 같은 원금에 잔액 이자를 더해 내고 총이자가 만기일시보다 적다", () => {
  const result = calculateEqualPrincipal(12_000, 12, 1, 0);
  assert.equal(result.monthlyPaymentFirst, 11_200_000);
  assert.equal(result.monthlyPaymentLast, 10_100_000);
  assert.equal(result.totalInterest, 7_800_000);
  assert.equal(result.totalPayment, 127_800_000);
  assert.equal(result.schedule[0].principalPaid, 10_000_000);
  assert.equal(result.schedule[11].remainingBalance, 0);
  assert.equal(result.schedule.reduce((sum, row) => sum + row.principalPaid, 0), 120_000_000);
  assert.ok(result.totalInterest < calculateBullet(12_000, 12, 1).totalInterest);
});

test("거치기간 동안은 이자만 내고, 거치 후 남은 기간에 원금을 균등히 나눠 상환한다", () => {
  const result = calculateEqualPrincipal(12_000, 12, 2, 1);
  assert.equal(result.schedule.length, 24);
  assert.equal(result.monthlyPaymentFirst, 1_200_000);
  assert.ok(result.schedule.slice(0, 12).every((row) => row.principalPaid === 0 && row.payment === 1_200_000));
  assert.equal(result.totalInterest, 22_200_000);
  assert.equal(result.monthlyPaymentLast, 10_100_000);

  // 거치기간이 대출기간-1년을 넘으면 1년으로 줄어든다 (이자 0 → 거치 중 납입 0원)
  const clamped = calculateEqualPrincipal(10_000, 0, 2, 3);
  assert.equal(clamped.schedule.length, 24);
  assert.equal(clamped.monthlyPaymentFirst, 0);
  assert.equal(clamped.schedule[12].payment, 8_333_333);
  assert.equal(clamped.totalPayment, 100_000_000);
});

test("원리금균등상환: 이자가 0이면 매달 같은 금액을 내고 마지막 달에 남은 원금을 정산한다", () => {
  const result = calculateEqualPayment(10_000, 0, 1, 0);
  assert.equal(result.monthlyPaymentFirst, 8_333_333);
  assert.equal(result.monthlyPaymentLast, 8_333_337);
  assert.equal(result.totalInterest, 0);
  assert.equal(result.totalPayment, 100_000_000);
  assert.equal(result.schedule.reduce((sum, row) => sum + row.principalPaid, 0), 100_000_000);
  assert.equal(result.schedule[11].remainingBalance, 0);
});

test("원리금균등상환: 1,200만원 연 12% 1년의 월 납입금과 총이자", () => {
  const result = calculateEqualPayment(12_000, 12, 1, 0);
  assert.equal(result.monthlyPaymentFirst, 10_661_855);
  assert.equal(result.monthlyPaymentLast, 10_661_851);
  assert.equal(result.totalInterest, 7_942_256);
  assert.equal(result.totalPayment, 127_942_256);
  assert.equal(result.schedule.reduce((sum, row) => sum + row.principalPaid, 0), 120_000_000);
  assert.equal(result.schedule[11].remainingBalance, 0);
});

test("calculateAllMethods는 총이자가 가장 적은 원금균등을 추천하고 차이를 반환한다", () => {
  const result = calculateAllMethods({ principal: 12_000, annualRate: 12, termYears: 1, gracePeriodYears: 0 });
  assert.equal(result.recommendation, "equal_principal");
  assert.deepEqual(result.results.equalPrincipal, calculateEqualPrincipal(12_000, 12, 1, 0));
  // 1억 2,000만원 12% 1년 만기일시 이자: 월 1,200,000원 × 12 = 14,400,000원
  assert.equal(result.results.bullet.totalInterest, 14_400_000);
  assert.equal(result.interestDiff.epVsBullet, 14_400_000 - 7_942_256);
  assert.equal(result.interestDiff.eprVsBullet, 14_400_000 - 7_800_000);
  assert.equal(result.interestDiff.epVsEpr, 7_942_256 - 7_800_000);
});

test("calculateAllMethods는 거치기간을 대출기간-1년으로 줄이고, 이자가 같으면 원리금균등을 추천한다", () => {
  const result = calculateAllMethods({ principal: 10_000, annualRate: 0, termYears: 1, gracePeriodYears: 5 });
  assert.equal(result.input.gracePeriodYears, 0);
  assert.equal(result.results.equalPayment.totalInterest, 0);
  assert.equal(result.results.equalPrincipal.totalInterest, 0);
  assert.equal(result.results.bullet.totalInterest, 0);
  assert.equal(result.recommendation, "equal_payment");
});

// ---------------------------------------------------------------------------
// 대출: DSR (dsr.ts)
// ---------------------------------------------------------------------------

const NEW_LOAN = { type: "mortgage", amount: 30_000, annualRate: 12, termYears: 10, repaymentMethod: "equal_principal" };

test("DSR: 원금균등 신규 대출의 연간 상환액은 (원금/개월 + 잔액 이자) × 12로 구한다", () => {
  const result = calculateDSR({ annualIncome: 6000, region: "capital", existingLoans: [], newLoan: NEW_LOAN });
  // 3억 × 12% × 10년: (300,000,000/120 + 300,000,000 × 1%) × 12 = 66,000,000원 → 6,000만원 대비 110%
  assert.equal(result.existingDSR, 0);
  assert.equal(result.newLoanDSR, 110);
  assert.equal(result.totalDSR, 110);
  assert.equal(result.limit, 40);
  assert.equal(result.status, "over");
  // 한도: 6,000만원 × 40% = 2,400만원/년 → 월 200만원 ÷ (1/120 + 1%) = 109,090,909원
  assert.equal(result.maxLoanAmount, 109_090_909);
  // 수도권 주택담보 스트레스 금리 +1.5%p → 13.5%
  assert.equal(result.stressDSR.applied, true);
  assert.equal(result.stressDSR.addedRate, 1.5);
  assert.equal(result.stressDSR.totalDSRWithStress, 117.5);
  assert.equal(result.stressDSR.maxLoanWithStress, 102_127_660);
  // 반올림 전 값의 차이 109,090,909.09 − 102,127,659.57 = 6,963,249.52 → 6,963,250
  assert.equal(result.stressDSR.limitReduction, 6_963_250);
});

test("DSR: 원리금균등 신규 대출은 월 상환액 공식 기준이며 DSR 40% 한도와 스트레스 한도를 구한다", () => {
  const result = calculateDSR({
    annualIncome: 60_000,
    region: "capital",
    existingLoans: [],
    newLoan: { type: "mortgage", amount: 1_200, annualRate: 12, termYears: 1, repaymentMethod: "equal_payment" },
  });
  // 1,200만원 연 12% 1년 원리금균등 월 납입 10,661,854.64원 × 12 = 127,942,255.7원 → 6억 대비 2.13%
  assert.equal(result.newLoanDSR, 2.13);
  assert.equal(result.status, "safe");
  // 월 2,000만원 ÷ (r(1+r)^n / ((1+r)^n − 1)) = 225,101,549원
  assert.equal(result.maxLoanAmount, 225_101_549);
  assert.equal(result.stressDSR.totalDSRWithStress, 2.15);
  assert.equal(result.stressDSR.maxLoanWithStress, 223_333_860);
  assert.equal(result.stressDSR.limitReduction, 1_767_689);
});

test("DSR: 상태는 32% 이하 안전, 40% 이하 주의, 초과 시 초과다", () => {
  const run = (amount) =>
    calculateDSR({
      annualIncome: 6000,
      region: "capital",
      existingLoans: [],
      newLoan: { type: "mortgage", amount, annualRate: 0, termYears: 10, repaymentMethod: "equal_principal" },
    });
  // 이자가 0이면 원금균등 연간 상환액 = 원금/10 → 6,000만원 연소득 대비 DSR
  assert.equal(run(18_000).totalDSR, 30);
  assert.equal(run(18_000).status, "safe");
  assert.equal(run(18_000).stressDSR.totalDSRWithStress, 34.5);
  assert.equal(run(19_200).totalDSR, 32);
  assert.equal(run(19_200).status, "safe");
  assert.equal(run(21_600).totalDSR, 36);
  assert.equal(run(21_600).status, "caution");
  assert.equal(run(24_000).totalDSR, 40);
  assert.equal(run(24_000).status, "caution");
  assert.equal(run(30_000).totalDSR, 50);
  assert.equal(run(30_000).status, "over");
});

test("DSR: 기존 대출 상환액은 합산 DSR에 더하고 신규 한도에서 차감한다", () => {
  const result = calculateDSR({
    annualIncome: 6000,
    region: "capital",
    existingLoans: [{ type: "credit", balance: 6000, annualRate: 0, remainingYears: 5, repaymentMethod: "equal_payment" }],
    newLoan: { type: "mortgage", amount: 18_000, annualRate: 0, termYears: 10, repaymentMethod: "equal_principal" },
  });
  // 기존 6,000만원 0% 5년: 1,000만원/년 → 20%. 신규 1,800만원 0% 10년: 180만원/년 → 30%
  assert.equal(result.existingDSR, 20);
  assert.equal(result.newLoanDSR, 30);
  assert.equal(result.totalDSR, 50);
  assert.equal(result.status, "over");
  // 남은 한도 20% = 1,200만원/년 → 월 100만원, 이자 0이므로 120개월치 12,000만원
  assert.equal(result.maxLoanAmount, 120_000_000);
  // 스트레스 1.5%: (150만원 + 22.5만원) × 12 = 2,070만원 → 34.5% + 20% = 54.5%
  assert.equal(result.stressDSR.totalDSRWithStress, 54.5);
  // 100만원 ÷ (1/120 + 0.125%) = 104,347,826원
  assert.equal(result.stressDSR.maxLoanWithStress, 104_347_826);
  assert.equal(result.stressDSR.limitReduction, 15_652_174);
});

test("DSR: 만기일시는 잔여기간과 60개월 중 짧은 쪽으로 나눈 원금에 이자를 더한다", () => {
  const result = calculateDSR({
    annualIncome: 6000,
    region: "capital",
    existingLoans: [],
    newLoan: { type: "mortgage", amount: 10_000, annualRate: 0, termYears: 10, repaymentMethod: "bullet" },
  });
  // 1억 ÷ 60개월 × 12 = 2,000만원 → 6,000만원 대비 33.33%
  assert.equal(result.newLoanDSR, 33.33);
});

test("DSR: 신용대출은 잔액 1억 이하면 스트레스 금리를 매기지 않고, 지역별 가산금리가 다르다", () => {
  const run = (region, type, amount) =>
    calculateDSR({
      annualIncome: 6000,
      region,
      existingLoans: [],
      newLoan: { type, amount, annualRate: 0, termYears: 10, repaymentMethod: "equal_principal" },
    });
  const small = run("capital", "credit", 10_000);
  assert.equal(small.totalDSR, 16.67);
  assert.equal(small.stressDSR.addedRate, 0);
  assert.equal(small.stressDSR.totalDSRWithStress, 16.67);
  assert.equal(small.stressDSR.limitReduction, 0);

  assert.equal(run("capital", "credit", 10_001).stressDSR.addedRate, 1.5);
  assert.equal(run("non_capital", "credit", 10_001).stressDSR.addedRate, 0.75);
  assert.equal(run("capital", "mortgage", 10_000).stressDSR.addedRate, 1.5);
  assert.equal(run("non_capital", "mortgage", 10_000).stressDSR.addedRate, 0.75);
});

// ---------------------------------------------------------------------------
// 대출: 중도상환수수료 (prepayment.ts)
// ---------------------------------------------------------------------------

test("중도상환수수료 = 상환금액 × 수수료율 × (남은일수 / 부과기간일수)", () => {
  const result = calculatePrepaymentFee({
    balance: 300_000_000,
    prepaymentAmount: 100_000_000,
    feeRate: 1.3,
    feePeriodYears: 3,
    elapsedDays: 360,
  });
  assert.equal(result.grossFee, 1_300_000);
  assert.equal(result.exemptionRate, 0.3288);
  assert.equal(result.remainingDays, 735);
  assert.equal(result.netFee, 872_603);
});

test("중도상환수수료: 경과 0일이면 전액, 부과기간이 지났으면 전액 면제다", () => {
  const start = calculatePrepaymentFee({
    balance: 300_000_000,
    prepaymentAmount: 100_000_000,
    feeRate: 1.3,
    feePeriodYears: 3,
    elapsedDays: 0,
  });
  assert.deepEqual(start, { grossFee: 1_300_000, exemptionRate: 0, netFee: 1_300_000, remainingDays: 1095 });

  const done = calculatePrepaymentFee({
    balance: 300_000_000,
    prepaymentAmount: 100_000_000,
    feeRate: 1.3,
    feePeriodYears: 3,
    elapsedDays: 2000,
  });
  assert.deepEqual(done, { grossFee: 1_300_000, exemptionRate: 1, netFee: 0, remainingDays: 0 });

  const noPeriod = calculatePrepaymentFee({
    balance: 300_000_000,
    prepaymentAmount: 100_000_000,
    feeRate: 1.3,
    feePeriodYears: 0,
    elapsedDays: 0,
  });
  assert.deepEqual(noPeriod, { grossFee: 1_300_000, exemptionRate: 1, netFee: 0, remainingDays: 0 });
});

test("중도상환수수료는 원 단위로 반올림한다", () => {
  const result = calculatePrepaymentFee({
    balance: 1_000_000,
    prepaymentAmount: 1_000_000,
    feeRate: 0.005,
    feePeriodYears: 1,
    elapsedDays: 0,
  });
  assert.equal(result.grossFee, 50);
  assert.equal(result.netFee, 50);
});

// ---------------------------------------------------------------------------
// 대출: 대환대출 (refinance.ts)
// ---------------------------------------------------------------------------

const ZERO_EXISTING = {
  balance: 10_000,
  annualRate: 0,
  remainingYears: 1,
  repaymentMethod: "equal_payment",
  prepaymentFeeRate: 0,
  elapsedMonths: 0,
  feePeriodYears: 3,
};
const ZERO_NEW = { annualRate: 0, termYears: 1, repaymentMethod: "equal_payment" };

test("대환대출: 조건이 같으면 비용 차이가 0이고 손익분기점이 없다", () => {
  const result = calculateRefinance({ existing: ZERO_EXISTING, new: ZERO_NEW });
  assert.equal(result.existingTotalInterest, 0);
  assert.equal(result.newTotalInterest, 0);
  assert.equal(result.prepaymentFee, 0);
  assert.equal(result.existingTotalCost, 0);
  assert.equal(result.newTotalCost, 0);
  assert.equal(result.savings, 0);
  assert.equal(result.verdict, "keep");
  assert.equal(result.breakEvenMonth, null);
  assert.equal(result.monthlyCostComparison.length, 12);
  // 원리금균등 월 납입 100,000,000 / 12 = 8,333,333원 (마지막 달 정산분은 누적에 반영되지 않는다)
  assert.deepEqual(result.monthlyCostComparison[0], { month: 1, existingCumulative: 8_333_333, newCumulative: 8_333_333 });
  assert.deepEqual(result.monthlyCostComparison[11], { month: 12, existingCumulative: 99_999_996, newCumulative: 99_999_996 });
});

test("대환대출: 금리가 낮은 신규 대출로 갈아타면 절약액만큼 'refinance', 첫 달부터 손익분기다", () => {
  const result = calculateRefinance({
    existing: { ...ZERO_EXISTING, annualRate: 12, balance: 1200, repaymentMethod: "bullet" },
    new: { ...ZERO_NEW, repaymentMethod: "bullet" },
  });
  // 기존 1,200만원 12% 만기일시 1년: 월 120,000원 × 12 = 1,440,000원
  assert.equal(result.existingTotalInterest, 1_440_000);
  assert.equal(result.newTotalInterest, 0);
  assert.equal(result.savings, 1_440_000);
  assert.equal(result.verdict, "refinance");
  assert.equal(result.breakEvenMonth, 1);
  assert.deepEqual(result.monthlyCostComparison[0], { month: 1, existingCumulative: 120_000, newCumulative: 0 });
  assert.deepEqual(result.monthlyCostComparison[11], { month: 12, existingCumulative: 1_440_000, newCumulative: 0 });
});

test("대환대출: 절약액이 기존 비용의 1% 미만이면 'neutral', 손해면 'keep'이다", () => {
  const neutral = calculateRefinance({
    existing: { ...ZERO_EXISTING, annualRate: 12, balance: 1200, repaymentMethod: "bullet" },
    new: { ...ZERO_NEW, annualRate: 12, repaymentMethod: "bullet" },
  });
  assert.equal(neutral.savings, 0);
  assert.equal(neutral.verdict, "neutral");

  const keep = calculateRefinance({
    existing: { ...ZERO_EXISTING, prepaymentFeeRate: 1.3, feePeriodYears: 1 },
    new: ZERO_NEW,
  });
  // 수수료 100,000,000 × 1.3% × 365/365 = 1,300,000원이 그대로 추가 비용
  assert.equal(keep.prepaymentFee, 1_300_000);
  assert.equal(keep.newTotalCost, 1_300_000);
  assert.equal(keep.savings, -1_300_000);
  assert.equal(keep.verdict, "keep");
  assert.equal(keep.breakEvenMonth, null);
});

test("대환대출: 중도상환수수료는 경과 개월 × 30일로 남은 일수를 계산하고, 누적 비교는 12개월마다 기록한다", () => {
  const result = calculateRefinance({
    existing: { ...ZERO_EXISTING, prepaymentFeeRate: 1.3, elapsedMonths: 36, feePeriodYears: 3, remainingYears: 2 },
    new: ZERO_NEW,
  });
  // 1,095일 중 1,080일 경과 → 15일 남음: 1,300,000 × 15 / 1,095 = 17,808원
  assert.equal(result.prepaymentFee, 17_808);
  // 기존 24개월 vs 신규 12개월 → 1~12개월 + 24개월 = 13개 레코드
  assert.equal(result.monthlyCostComparison.length, 13);
  assert.equal(result.monthlyCostComparison[12].month, 24);
});

// ---------------------------------------------------------------------------
// 육아: 육아휴직 급여 (calculate-leave.ts)
// ---------------------------------------------------------------------------

test("육아휴직 급여는 구간별 상한·하한(월 70만원)을 적용한다", () => {
  // 통상임금 300만원: 1~3월 250만원, 4~6월 200만원, 7~12월 300 × 0.8 = 240만원 → 160만원 상한
  assert.equal(calculateStandardMonthly(300, 1), 250);
  assert.equal(calculateStandardMonthly(300, 3), 250);
  assert.equal(calculateStandardMonthly(300, 4), 200);
  assert.equal(calculateStandardMonthly(300, 6), 200);
  assert.equal(calculateStandardMonthly(300, 7), 160);
  assert.equal(calculateStandardMonthly(300, 12), 160);
  assert.equal(calculateStandardMonthly(300, 13), 0);
  // 통상임금 50만원은 하한 70만원, 100만원의 7월은 80만원
  assert.equal(calculateStandardMonthly(50, 1), 70);
  assert.equal(calculateStandardMonthly(100, 7), 80);
});

test("6+6 육아휴직 급여는 1~6월에 월별 상한(250·250·300·350·400·450만원)을 적용하고 이후는 일반 기준이다", () => {
  assert.equal(calculateSixPlusSixMonthly(300, 1), 250);
  assert.equal(calculateSixPlusSixMonthly(300, 2), 250);
  assert.equal(calculateSixPlusSixMonthly(300, 3), 300);
  assert.equal(calculateSixPlusSixMonthly(300, 4), 300);
  assert.equal(calculateSixPlusSixMonthly(300, 6), 300);
  assert.equal(calculateSixPlusSixMonthly(500, 3), 300);
  assert.equal(calculateSixPlusSixMonthly(500, 4), 350);
  assert.equal(calculateSixPlusSixMonthly(500, 5), 400);
  assert.equal(calculateSixPlusSixMonthly(500, 6), 450);
  assert.equal(calculateSixPlusSixMonthly(50, 1), 70);
  assert.equal(calculateSixPlusSixMonthly(300, 7), 160);
});

test("calculateLeavePay는 기간만큼 월별 급여 배열을 만든다", () => {
  assert.deepEqual(calculateLeavePay(300, 12, false), [250, 250, 250, 200, 200, 200, 160, 160, 160, 160, 160, 160]);
  assert.deepEqual(calculateLeavePay(300, 12, true), [250, 250, 300, 300, 300, 300, 160, 160, 160, 160, 160, 160]);
  assert.deepEqual(calculateLeavePay(300, 6, true), [250, 250, 300, 300, 300, 300]);
  assert.deepEqual(calculateLeavePay(300, 0, false), []);
});

test("배우자가 휴직하지 않으면 6+6 대상이 아니고 일반 급여만 계산한다", () => {
  const result = calculateLeaveResult({
    salary: 300,
    leaveDuration: 12,
    spouseLeave: false,
    spouseSalary: 300,
    spouseLeaveDuration: 6,
    childAgeMonths: 0,
  });
  assert.equal(result.isEligibleForSixPlusSix, false);
  assert.deepEqual(result.spouseStandard, []);
  assert.deepEqual(result.spouseSixPlusSix, []);
  assert.deepEqual(result.selfSixPlusSix, result.selfStandard);
  assert.equal(result.standardTotal, 2310);
  assert.equal(result.sixPlusSixTotal, 2310);
  assert.equal(result.difference, 0);
});

test("배우자 모두 휴직하고 자녀가 18개월 이내면 6+6 적용 분이 더 많다", () => {
  const input = {
    salary: 300,
    leaveDuration: 12,
    spouseLeave: true,
    spouseSalary: 300,
    spouseLeaveDuration: 6,
    childAgeMonths: 18,
  };
  const result = calculateLeaveResult(input);
  assert.equal(result.isEligibleForSixPlusSix, true);
  assert.deepEqual(result.spouseStandard, [250, 250, 250, 200, 200, 200]);
  assert.deepEqual(result.spouseSixPlusSix, [250, 250, 300, 300, 300, 300]);
  // 본인 2,310 + 배우자 1,350 = 3,660만원 vs 본인 2,660 + 배우자 1,700 = 4,360만원
  assert.equal(result.standardTotal, 3660);
  assert.equal(result.sixPlusSixTotal, 4360);
  assert.equal(result.difference, 700);

  const tooOld = calculateLeaveResult({ ...input, childAgeMonths: 19 });
  assert.equal(tooOld.isEligibleForSixPlusSix, false);
  assert.equal(tooOld.sixPlusSixTotal, tooOld.standardTotal);
  assert.deepEqual(tooOld.spouseSixPlusSix, tooOld.spouseStandard);
});

// ---------------------------------------------------------------------------
// 육아: 출산 지원금 (calculate-benefits.ts)
// ---------------------------------------------------------------------------

test("부모급여는 0세 월 100만원 × 12 + 1세 월 50만원 × 12 = 1,800만원이다", () => {
  assert.deepEqual(calculateParentalAllowance(), { total: 1800, age0Total: 1200, age1Total: 600 });
});

test("아동수당은 월 10만원에 지역별 가산(비수도권 0.5·인구감소우선 1·인구감소특별 2만원)을 더해 108개월치다", () => {
  assert.deepEqual(calculateChildAllowance("서울특별시", "강남구"), { monthlyAmount: 10, totalMonths: 108, total: 1080 });
  assert.deepEqual(calculateChildAllowance("부산광역시", "해운대구"), { monthlyAmount: 10.5, totalMonths: 108, total: 1134 });
  assert.deepEqual(calculateChildAllowance("강원특별자치도", "영월군"), { monthlyAmount: 11, totalMonths: 108, total: 1188 });
  assert.deepEqual(calculateChildAllowance("전라남도", "여수시"), { monthlyAmount: 12, totalMonths: 108, total: 1296 });
  assert.deepEqual(calculateChildAllowance("제주특별자치도"), { monthlyAmount: 10.5, totalMonths: 108, total: 1134 });
});

test("첫만남이용권은 첫째 200만원, 둘째 이상 300만원이고 지자체 지원금은 시군구 데이터를 따른다", () => {
  assert.equal(calculateFirstMeetVoucher("first"), 200);
  assert.equal(calculateFirstMeetVoucher("second"), 300);
  assert.equal(calculateFirstMeetVoucher("thirdOrMore"), 300);

  assert.equal(calculateLocalBenefit("서울특별시", "강남구", "first"), 100);
  assert.equal(calculateLocalBenefit("서울특별시", "강남구", "second"), 150);
  assert.equal(calculateLocalBenefit("경기도", "화성시", "thirdOrMore"), 500);
  assert.equal(calculateLocalBenefit("서울특별시", "없는구", "first"), 0);
});

test("육아휴직을 안 쓰면 지원금은 부모급여 + 아동수당 + 첫만남이용권 + 지자체 지원금이다", () => {
  const result = calculateTotalBenefits({
    sido: "서울특별시",
    sigungu: "강남구",
    childOrder: "first",
    isDualIncome: false,
    salary1: 300,
    salary2: 300,
    leaveType: "none",
  });
  assert.equal(result.parentalAllowance, 1800);
  assert.equal(result.childAllowance, 1080);
  assert.equal(result.firstMeetVoucher, 200);
  assert.equal(result.localBenefit, 100);
  assert.equal(result.leavePay, 0);
  assert.equal(result.total, 3180);
  assert.deepEqual(result.details.map((d) => d.name), ["부모급여", "아동수당", "첫만남이용권", "지자체 출산지원금"]);
});

test("부모 모두 12개월·6개월 휴직하면 6+6 급여 4,360만원이 더해진다", () => {
  const result = calculateTotalBenefits({
    sido: "서울특별시",
    sigungu: "강남구",
    childOrder: "second",
    isDualIncome: true,
    salary1: 300,
    salary2: 300,
    leaveType: "both",
  });
  assert.equal(result.firstMeetVoucher, 300);
  assert.equal(result.localBenefit, 150);
  assert.equal(result.leavePay, 4360);
  assert.equal(result.total, 1800 + 1080 + 300 + 150 + 4360);
  const leave = result.details.find((d) => d.name === "육아휴직 급여");
  assert.equal(leave.period, "12개월");
  assert.equal(leave.description, "6+6 적용");
});

test("본인만 휴직하면 일반 급여 기준(2,310만원)이고, 데이터 없는 지역은 지자체 지원금이 0원이다", () => {
  const result = calculateTotalBenefits({
    sido: "경기도",
    sigungu: "없는시",
    childOrder: "thirdOrMore",
    isDualIncome: false,
    salary1: 300,
    salary2: 300,
    leaveType: "self",
  });
  assert.equal(result.localBenefit, 0);
  assert.equal(result.leavePay, 2310);
  assert.equal(result.total, 1800 + 1080 + 300 + 0 + 2310);
  assert.equal(result.details.length, 4);
  assert.equal(result.details[3].description, "일반 급여");
});

// ---------------------------------------------------------------------------
// 생활도구: 글자수 세기 (char-count.ts)
// ---------------------------------------------------------------------------

test("빈 텍스트는 모든 항목이 0이다", () => {
  assert.deepEqual(countChars(""), { length: 0, lengthNoSpace: 0, grapheme: 0, words: 0, lines: 0, bytes: 0 });
});

test("아스키 텍스트는 공백 포함/제외 글자수, 단어수, 줄수, 바이트수를 센다", () => {
  assert.deepEqual(countChars("Hello world"), { length: 11, lengthNoSpace: 10, grapheme: 11, words: 2, lines: 1, bytes: 11 });
  assert.deepEqual(countChars("a\nb\n\nc"), { length: 6, lengthNoSpace: 3, grapheme: 6, words: 3, lines: 4, bytes: 6 });
  assert.equal(countChars("a\tb").lengthNoSpace, 2);
});

test("한글 조합형·이모지는 grapheme 기준으로 1글자, 코드포인트·UTF-8 바이트는 실제 크기로 센다", () => {
  const decomposed = countChars("\u1112\u1161\u11AB");
  assert.equal(decomposed.length, 3);
  assert.equal(decomposed.grapheme, 1);
  assert.equal(decomposed.bytes, 9);

  const family = countChars("한글 \u{1F468}\u200D\u{1F469}\u200D\u{1F467}");
  // 한글(2) + 공백(1) + 가족 이모지(사람 3 + ZWJ 2 = 5 코드포인트)
  assert.equal(family.length, 8);
  assert.equal(family.lengthNoSpace, 7);
  assert.equal(family.grapheme, 4);
  // 한글 2×3바이트 + 공백 1 + 이모지 3×4바이트 + ZWJ 2×3바이트
  assert.equal(family.bytes, 25);
});

// ---------------------------------------------------------------------------
// 생활도구: 디데이 (d-day.ts)
// ---------------------------------------------------------------------------

test("날짜 문자열은 로컬 자정으로 파싱되고 YYYY-MM-DD로 돌아온다", () => {
  const parsed = parseLocalDate("2026-03-05");
  assert.equal(parsed.getFullYear(), 2026);
  assert.equal(parsed.getMonth(), 2);
  assert.equal(parsed.getDate(), 5);
  assert.equal(parsed.getHours(), 0);
  assert.equal(toDateString(parsed), "2026-03-05");
  assert.equal(toDateString(new Date(2026, 2, 5, 15, 30)), "2026-03-05");
  assert.match(toDateString(), /^\d{4}-\d{2}-\d{2}$/);
});

test("daysUntil은 자정 기준 일수 차이를 남은 날은 양수, 지난 날은 음수로 돌려준다", () => {
  assert.equal(daysUntil(parseLocalDate("2026-01-10"), parseLocalDate("2026-01-01")), 9);
  assert.equal(daysUntil(parseLocalDate("2025-12-31"), parseLocalDate("2026-01-01")), -1);
  assert.equal(daysUntil(parseLocalDate("2026-01-10"), parseLocalDate("2026-01-10")), 0);
  assert.equal(daysUntil(parseLocalDate("2026-03-01"), parseLocalDate("2026-02-01")), 28);
  assert.equal(daysUntil(parseLocalDate("2024-03-01"), parseLocalDate("2024-02-01")), 29);
  // 같은 날 시각만 다르면 0일
  assert.equal(daysUntil(new Date(2026, 0, 10, 23, 59), new Date(2026, 0, 10, 0, 1)), 0);
});

test("formatDDay는 D-DAY, D-N, D+N 중 하나로 표시한다", () => {
  assert.equal(formatDDay(0), "D-DAY");
  assert.equal(formatDDay(5), "D-5");
  assert.equal(formatDDay(-3), "D+3");
});

test("dateFromOffset은 월·년 경계와 윤년을 넘겨 날짜를 더하고 뺀다", () => {
  assert.equal(toDateString(dateFromOffset(parseLocalDate("2026-01-31"), 1)), "2026-02-01");
  assert.equal(toDateString(dateFromOffset(parseLocalDate("2026-03-01"), -1)), "2026-02-28");
  assert.equal(toDateString(dateFromOffset(parseLocalDate("2024-02-28"), 1)), "2024-02-29");
  assert.equal(toDateString(dateFromOffset(parseLocalDate("2026-12-31"), 1)), "2027-01-01");
  assert.equal(toDateString(dateFromOffset(parseLocalDate("2026-05-05"), 0)), "2026-05-05");
});

test("formatDateKorean은 한국어 요일까지 표시한다", () => {
  assert.equal(formatDateKorean(parseLocalDate("2026-01-01")), "2026년 1월 1일 목요일");
});

// ---------------------------------------------------------------------------
// 생활도구: 로또 (lotto.ts, random.ts)
// ---------------------------------------------------------------------------

test("로또 번호는 1~45 중 중복 없는 6개를 오름차순으로 뽑는다", () => {
  const draws = Array.from({ length: 100 }, () => generateLotto());
  for (const numbers of draws) {
    assert.equal(numbers.length, 6);
    assert.equal(new Set(numbers).size, 6);
    assert.ok(numbers.every((n) => Number.isInteger(n) && n >= 1 && n <= 45));
    assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b));
  }
  // 100회 뽑아서 한 가지 조합만 나올 수 없다
  assert.ok(new Set(draws.map((numbers) => numbers.join(","))).size > 1);
});

test("secureRandomInt는 0 이상 max 미만 정수를 고르게 뽑고, max가 0 이하이면 0이다", () => {
  assert.equal(secureRandomInt(0), 0);
  assert.equal(secureRandomInt(-5), 0);
  for (let i = 0; i < 50; i++) assert.equal(secureRandomInt(1), 0);
  const seen = new Set();
  for (let i = 0; i < 3000; i++) {
    const v = secureRandomInt(6);
    assert.ok(Number.isInteger(v) && v >= 0 && v < 6);
    seen.add(v);
  }
  assert.deepEqual([...seen].sort(), [0, 1, 2, 3, 4, 5]);
});

test("secureShuffle는 원본을 보존하고 같은 원소로 새 배열을 섞는다", () => {
  const original = [1, 2, 3, 4];
  const results = Array.from({ length: 200 }, () => secureShuffle(original));
  for (const shuffled of results) {
    assert.notStrictEqual(shuffled, original);
    assert.deepEqual([...shuffled].sort(), original);
  }
  assert.deepEqual(original, [1, 2, 3, 4]);
  assert.ok(new Set(results.map((r) => r.join(","))).size > 1);
  assert.deepEqual(secureShuffle([]), []);
});

// ---------------------------------------------------------------------------
// 생활도구: 비밀번호 (password.ts)
// ---------------------------------------------------------------------------

test("기본 옵션은 16자에 대소문자·숫자·특수문자를 모두 쓴다", () => {
  assert.deepEqual(DEFAULT_PASSWORD_OPTIONS, { length: 16, upper: true, lower: true, digits: true, symbols: true });
  const pw = generatePassword(DEFAULT_PASSWORD_OPTIONS);
  assert.equal(pw.length, 16);
  assert.match(pw, /^[A-Za-z0-9!@#$%^&*()\-_=+\[\]{};:,.?]+$/);
});

test("선택한 문자 집합만 쓰고 길이를 지키며, 아무것도 선택하지 않으면 소문자로 뽑는다", () => {
  assert.match(generatePassword({ length: 12, upper: true, lower: false, digits: false, symbols: false }), /^[A-Z]{12}$/);
  assert.match(generatePassword({ length: 8, upper: false, lower: true, digits: false, symbols: false }), /^[a-z]{8}$/);
  assert.match(generatePassword({ length: 6, upper: false, lower: false, digits: true, symbols: false }), /^[0-9]{6}$/);
  assert.match(generatePassword({ length: 10, upper: false, lower: false, digits: false, symbols: true }), /^[!@#$%^&*()\-_=+\[\]{};:,.?]{10}$/);
  assert.match(generatePassword({ length: 5, upper: false, lower: false, digits: false, symbols: false }), /^[a-z]{5}$/);
  assert.equal(generatePassword({ ...DEFAULT_PASSWORD_OPTIONS, length: 40 }).length, 40);
});

test("모든 집합을 켠 긴 비밀번호는 각 집합의 문자를 최소 한 개씩 포함한다", () => {
  const pw = generatePassword({ ...DEFAULT_PASSWORD_OPTIONS, length: 300 });
  assert.match(pw, /[A-Z]/);
  assert.match(pw, /[a-z]/);
  assert.match(pw, /[0-9]/);
  assert.match(pw, /[^A-Za-z0-9]/);
});

test("passwordStrength는 길이 4점 × 최대 20 + 문자 종류당 10점으로 0~100점을 매긴다", () => {
  assert.deepEqual(passwordStrength(""), { score: 0, label: "약함", color: "red" });
  assert.deepEqual(passwordStrength("abc"), { score: 22, label: "약함", color: "red" });
  assert.deepEqual(passwordStrength("abcd1234"), { score: 52, label: "보통", color: "amber" });
  assert.deepEqual(passwordStrength("Abcd1234"), { score: 62, label: "강함", color: "emerald" });
  assert.deepEqual(passwordStrength("abcdefghijklmnopqrst"), { score: 90, label: "매우 강함", color: "green" });
  assert.deepEqual(passwordStrength("ABCDEFGHijklmnop!@#$4567"), { score: 100, label: "매우 강함", color: "green" });
});
