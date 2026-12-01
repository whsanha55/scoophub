"use client";

import { decodeShareParams } from "@/domains/calculators/lib/shared";

import { useState, useMemo, useEffect } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import SearchableDropdown from "@/domains/calculators/components/SearchableDropdown";
import StepperInput from "@/domains/calculators/components/StepperInput";
import ResultCard from "@/domains/calculators/components/ResultCard";
import BreakdownTable from "@/domains/calculators/components/BreakdownTable";
import TaxBracketChart from "@/domains/calculators/components/TaxBracketChart";
import TaxServiceComparison from "@/domains/calculators/components/TaxServiceComparison";
import { EXPENSE_RATES } from "@/domains/calculators/lib/data/tax/expense-rates";
import { calculateCombinedIncomeTax } from "@/domains/calculators/lib/calculators/tax/combined-income-tax";
import {
  estimatePrepaidTax,
  estimateNationalPension,
  estimateHealthInsurance,
  determineExpenseRateType,
} from "@/domains/calculators/lib/calculators/tax/auto-estimate";
import { calculateEarnedIncomeDeduction } from "@/domains/calculators/lib/data/tax/earned-income-deduction";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Link from "next/link";

const industryOptions = EXPENSE_RATES.map((e) => ({
  value: e.code,
  label: e.name,
}));

export default function ComprehensiveIncomeTaxPage() {
  // Business income
  const [bizRevenue, setBizRevenue] = useState<number | undefined>();
  const [industryCode, setIndustryCode] = useState<string | undefined>();
  const [bizTaxPaid, setBizTaxPaid] = useState<number | undefined>();

  // Employment income
  const [salary, setSalary] = useState<number | undefined>();
  const [salaryTaxPaid, setSalaryTaxPaid] = useState<number | undefined>();

  // Other income
  const [otherIncome, setOtherIncome] = useState<number | undefined>();

  // Deductions
  const [dependents, setDependents] = useState(1);
  const [pension, setPension] = useState<number | undefined>();
  const [health, setHealth] = useState<number | undefined>();
  const [otherDeductions, setOtherDeductions] = useState<number | undefined>();

  // 마운트 시점에 URL 공유 파라미터를 복원하는 의도적 패턴이라 effect에서 setState한다.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    if (p.bizRevenue) setBizRevenue(Number(p.bizRevenue));
    if (p.industryCode) setIndustryCode(p.industryCode);
    if (p.bizTaxPaid) setBizTaxPaid(Number(p.bizTaxPaid));
    if (p.salary) setSalary(Number(p.salary));
    if (p.salaryTaxPaid) setSalaryTaxPaid(Number(p.salaryTaxPaid));
    if (p.otherIncome) setOtherIncome(Number(p.otherIncome));
    if (p.dependents) setDependents(Number(p.dependents));
    if (p.pension) setPension(Number(p.pension));
    if (p.health) setHealth(Number(p.health));
    if (p.otherDeductions) setOtherDeductions(Number(p.otherDeductions));
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const industry = industryCode
    ? EXPENSE_RATES.find((e) => e.code === industryCode)
    : undefined;

  const result = useMemo(() => {
    const hasBiz = bizRevenue && industry;
    const hasSalary = salary;
    if (!hasBiz && !hasSalary) return null;

    const salaryWon = (salary ?? 0) * 10_000;
    const bizRevenueWon = (bizRevenue ?? 0) * 10_000;
    const otherIncomeWon = (otherIncome ?? 0) * 10_000;

    const businesses = industry && bizRevenueWon > 0 ? [{
      revenue: bizRevenueWon,
      expenseRate: determineExpenseRateType(bizRevenueWon, industry.threshold) === "simple"
        ? industry.simpleRate : industry.standardRate,
      taxPaid: bizTaxPaid ?? estimatePrepaidTax(bizRevenueWon),
    }] : [];

    // Other income: 60% expense deduction
    if (otherIncomeWon > 0) {
      businesses.push({
        revenue: otherIncomeWon,
        expenseRate: 60,
        taxPaid: 0,
      });
    }

    const salaryIncomeDeduction = calculateEarnedIncomeDeduction(salaryWon);
    const totalIncome = (salaryWon - salaryIncomeDeduction) +
      businesses.reduce((sum, b) => sum + b.revenue - b.revenue * b.expenseRate / 100, 0);

    return calculateCombinedIncomeTax({
      salary: salaryWon,
      salaryTaxPaid: salaryTaxPaid ?? 0,
      businesses,
      dependents,
      nationalPension: pension ?? estimateNationalPension(totalIncome),
      healthInsurance: health ?? estimateHealthInsurance(totalIncome),
      otherDeductions: otherDeductions ?? 0,
    });
  }, [bizRevenue, industry, bizTaxPaid, salary, salaryTaxPaid, otherIncome, dependents, pension, health, otherDeductions]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">종합소득세 계산기</h1>
        <p className="text-muted-foreground">
          복수 소득 유형(근로+사업+기타)을 포괄하는 정밀 세금 계산기
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        {/* Input */}
        <div className="w-full md:w-1/2 space-y-4">
          <Tabs defaultValue="business" className="w-full">
            <TabsList className="w-full">
              <TabsTrigger value="business" className="flex-1">사업소득 (3.3%)</TabsTrigger>
              <TabsTrigger value="salary" className="flex-1">근로소득</TabsTrigger>
              <TabsTrigger value="other" className="flex-1">기타소득</TabsTrigger>
            </TabsList>

            <TabsContent value="business" className="space-y-3 mt-3">
              <NumberInput label="사업 총수입" value={bizRevenue} onChange={setBizRevenue} suffix="만원" />
              <SearchableDropdown
                label="업종"
                options={industryOptions}
                value={industryCode}
                onChange={setIndustryCode}
                placeholder="업종 검색"
              />
              <NumberInput label="기납부세액 (3.3%)" value={bizTaxPaid} onChange={setBizTaxPaid}
                estimated={bizTaxPaid === undefined && (bizRevenue ?? 0) > 0} />
            </TabsContent>

            <TabsContent value="salary" className="space-y-3 mt-3">
              <NumberInput label="연봉 (세전)" value={salary} onChange={setSalary} suffix="만원" />
              <NumberInput label="기납부 근로소득세" value={salaryTaxPaid} onChange={setSalaryTaxPaid} />
            </TabsContent>

            <TabsContent value="other" className="space-y-3 mt-3">
              <NumberInput label="기타소득 금액" value={otherIncome} onChange={setOtherIncome} suffix="만원"
                helpText="필요경비 60% 자동 적용" />
            </TabsContent>
          </Tabs>

          <div className="border-t pt-4 space-y-3">
            <p className="text-sm font-medium">공제 항목</p>
            <StepperInput label="부양가족 수 (본인 포함)" value={dependents} onChange={setDependents} min={1} max={10} />
            <NumberInput label="국민연금" value={pension} onChange={setPension} estimated={pension === undefined} />
            <NumberInput label="건강보험료" value={health} onChange={setHealth} estimated={health === undefined} />
            <NumberInput label="기타 소득공제" value={otherDeductions} onChange={setOtherDeductions}
              helpText="주택자금, 기부금 등" />
          </div>
        </div>

        {/* Result */}
        <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
          {result ? (
            <>
              <ResultCard
                label={result.isRefund ? "예상 환급액" : "추가 납부액"}
                amount={result.refundOrPayment}
                isRefund={result.isRefund}
                size="large"
              />

              <TaxServiceComparison refundAmount={result.refundOrPayment} />

              <BreakdownTable
                title="단계별 계산 과정"
                rows={[
                  { label: "근로소득금액", value: result.salaryIncome },
                  { label: "사업소득금액", value: result.bizIncome },
                  { label: "= 종합소득금액", value: result.totalIncome, highlight: true },
                  { label: "(-) 소득공제", value: result.totalDeduction, indent: true },
                  { label: "= 과세표준", value: result.taxableIncome, highlight: true },
                  { label: "산출세액", value: result.calculatedTax },
                  { label: "= 결정세액", value: result.determinedTax, highlight: true },
                  { label: "(+) 지방소득세", value: result.localTax, indent: true },
                  { label: "= 총 결정세액", value: result.totalTax, highlight: true },
                  { label: "(-) 기납부세액", value: result.totalPrepaid },
                  { label: result.isRefund ? "= 환급액" : "= 추가납부액", value: Math.abs(result.refundOrPayment), highlight: true },
                ]}
              />

              <TaxBracketChart taxableIncome={result.taxableIncome} />

              <Link href="/tax/withholding-refund" className="text-sm text-blue-600 dark:text-blue-400 hover:underline block mt-4">
                3.3% 환급 간편 계산하기 →
              </Link>
            </>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">소득 정보를 입력하면 결과가 표시됩니다</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
