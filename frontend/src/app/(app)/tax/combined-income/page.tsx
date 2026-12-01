"use client";

import { decodeShareParams } from "@/domains/calculators/lib/shared";

import { useState, useMemo, useEffect } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import SearchableDropdown from "@/domains/calculators/components/SearchableDropdown";
import StepperInput from "@/domains/calculators/components/StepperInput";
import BreakdownTable from "@/domains/calculators/components/BreakdownTable";
import TaxBracketChart from "@/domains/calculators/components/TaxBracketChart";
import { EXPENSE_RATES } from "@/domains/calculators/lib/data/tax/expense-rates";
import { calculateCombinedIncomeTax } from "@/domains/calculators/lib/calculators/tax/combined-income-tax";
import { estimatePrepaidTax, determineExpenseRateType } from "@/domains/calculators/lib/calculators/tax/auto-estimate";
import { estimateMonthlyIncomeTax } from "@/domains/calculators/lib/data/tax/simplified-tax-table";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";

const industryOptions = EXPENSE_RATES.map((e) => ({ value: e.code, label: e.name }));

interface BizEntry { revenue?: number; industryCode?: string; }

export default function CombinedIncomePage() {
  const [salary, setSalary] = useState<number | undefined>();
  const [salaryTaxPaid, setSalaryTaxPaid] = useState<number | undefined>();
  const [businesses, setBusinesses] = useState<BizEntry[]>([{ revenue: undefined, industryCode: undefined }]);
  const [dependents, setDependents] = useState(1);

  // 마운트 시점에 URL 공유 파라미터를 복원하는 의도적 패턴이라 effect에서 setState한다.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    if (p.salary) setSalary(Number(p.salary));
    if (p.salaryTaxPaid) setSalaryTaxPaid(Number(p.salaryTaxPaid));
    if (p.dependents) setDependents(Number(p.dependents));
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const estimatedSalaryTax = useMemo(() => {
    if (!salary) return 0;
    return estimateMonthlyIncomeTax((salary * 10_000 - 200_000 * 12) / 12, dependents) * 12;
  }, [salary, dependents]);

  const result = useMemo(() => {
    if (!salary) return null;
    const salaryWon = salary * 10_000;

    const bizInputs = businesses
      .map((biz) => {
        if (!biz.revenue || !biz.industryCode) return null;
        const ind = EXPENSE_RATES.find((e) => e.code === biz.industryCode);
        if (!ind) return null;
        const rev = biz.revenue * 10_000;
        const rateType = determineExpenseRateType(rev, ind.threshold);
        return {
          revenue: rev,
          expenseRate: rateType === "simple" ? ind.simpleRate : ind.standardRate,
          taxPaid: estimatePrepaidTax(rev),
        };
      })
      .filter((b): b is NonNullable<typeof b> => b !== null);

    if (bizInputs.length === 0) return null;

    return calculateCombinedIncomeTax({
      salary: salaryWon,
      salaryTaxPaid: salaryTaxPaid ?? estimatedSalaryTax,
      businesses: bizInputs,
      dependents,
      nationalPension: 0,
      healthInsurance: 0,
      otherDeductions: 0,
    });
  }, [salary, salaryTaxPaid, businesses, dependents, estimatedSalaryTax]);

  const totalBizRevenue = businesses.reduce((sum, b) => sum + (b.revenue ?? 0), 0);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">복합소득 계산기</h1>
        <p className="text-muted-foreground">직장 연봉 + 부업 소득을 합산하여 세금 변화를 한눈에 확인하세요</p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-1/2 space-y-4">
          <p className="text-sm font-medium">근로소득</p>
          <NumberInput label="연봉 (세전)" value={salary} onChange={setSalary} suffix="만원" />
          <NumberInput label="기납부 근로소득세 (연간)" value={salaryTaxPaid ?? estimatedSalaryTax}
            onChange={setSalaryTaxPaid} estimated={salaryTaxPaid === undefined && estimatedSalaryTax > 0} />

          <div className="border-t pt-4">
            <p className="text-sm font-medium mb-3">사업소득 (부업)</p>
            {businesses.map((biz, i) => (
              <div key={i} className="space-y-3 mb-4 p-3 border rounded-lg">
                <NumberInput label={`부업 ${i + 1} 수입`} value={biz.revenue} onChange={(v) => {
                  const next = [...businesses]; next[i] = { ...next[i], revenue: v }; setBusinesses(next);
                }} suffix="만원" />
                <SearchableDropdown label="업종" options={industryOptions} value={biz.industryCode}
                  onChange={(v) => { const next = [...businesses]; next[i] = { ...next[i], industryCode: v }; setBusinesses(next); }}
                  placeholder="업종 검색" />
                {businesses.length > 1 && (
                  <Button variant="ghost" size="sm" onClick={() => setBusinesses(businesses.filter((_, j) => j !== i))}>
                    삭제
                  </Button>
                )}
              </div>
            ))}
            {businesses.length < 5 && (
              <Button variant="outline" size="sm" onClick={() => setBusinesses([...businesses, {}])}>
                + 부업 추가
              </Button>
            )}
          </div>

          <StepperInput label="부양가족 수 (본인 포함)" value={dependents} onChange={setDependents} min={1} max={10} />
        </div>

        <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
          {result ? (
            <>
              {/* Comparison card */}
              <Card>
                <CardContent className="py-4">
                  <p className="text-sm font-semibold mb-3">부업 전/후 비교</p>
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div></div>
                    <div className="text-center font-medium text-muted-foreground">근로만</div>
                    <div className="text-center font-medium">근로+부업</div>

                    <div className="text-muted-foreground">총소득</div>
                    <div className="text-center">{(salary ?? 0).toLocaleString()}만</div>
                    <div className="text-center font-medium">{((salary ?? 0) + totalBizRevenue).toLocaleString()}만</div>

                    <div className="text-muted-foreground">결정세액</div>
                    <div className="text-center">{result.salaryOnlyTax.toLocaleString()}원</div>
                    <div className="text-center font-medium">{result.totalTax.toLocaleString()}원</div>

                    <div className="text-muted-foreground">세금 차이</div>
                    <div className="text-center">-</div>
                    <div className="text-center font-medium text-red-600 dark:text-red-400">
                      +{result.additionalBurden.toLocaleString()}원
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-amber-200 bg-amber-50/50">
                <CardContent className="py-4">
                  <p className="text-sm text-muted-foreground">부업 실질 세부담률</p>
                  <p className="text-2xl font-bold">
                    {result.effectiveRate}%
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    부업 수입 {totalBizRevenue.toLocaleString()}만원 중 세금 {result.additionalBurden.toLocaleString()}원
                  </p>
                </CardContent>
              </Card>

              <div className={`text-center py-4 rounded-lg ${result.isRefund ? "bg-green-50 dark:bg-green-950" : "bg-red-50 dark:bg-red-950"}`}>
                <p className="text-sm text-muted-foreground mb-1">{result.isRefund ? "예상 환급액" : "추가 납부액"}</p>
                <p className={`text-3xl font-bold ${result.isRefund ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                  {result.isRefund ? "+" : ""}{result.refundOrPayment.toLocaleString("ko-KR")}원
                </p>
              </div>

              <BreakdownTable title="합산 계산 과정" rows={[
                { label: "근로소득금액", value: result.salaryIncome },
                { label: "사업소득금액", value: result.bizIncome },
                { label: "= 종합소득금액", value: result.totalIncome, highlight: true },
                { label: "(-) 소득공제", value: result.totalDeduction, indent: true },
                { label: "= 과세표준", value: result.taxableIncome, highlight: true },
                { label: "= 총 결정세액", value: result.totalTax, highlight: true },
                { label: "(-) 기납부세액", value: result.totalPrepaid },
                { label: result.isRefund ? "= 환급액" : "= 추가납부액", value: Math.abs(result.refundOrPayment), highlight: true },
              ]} />

              <TaxBracketChart taxableIncome={result.taxableIncome} />


              <div className="flex flex-col gap-2 mt-4">
                <Link href="/tax/bonus" className="text-sm text-blue-600 dark:text-blue-400 hover:underline">성과급 실수령액도 확인하기 →</Link>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">연봉과 부업 수입을 입력하면 비교 결과가 표시됩니다</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
