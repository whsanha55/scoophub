"use client";

import { decodeShareParams } from "@/domains/calculators/lib/shared";

import { useState, useMemo, useEffect } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import SearchableDropdown from "@/domains/calculators/components/SearchableDropdown";
import StepperInput from "@/domains/calculators/components/StepperInput";
import BreakdownTable from "@/domains/calculators/components/BreakdownTable";
import TaxServiceComparison from "@/domains/calculators/components/TaxServiceComparison";
import { EXPENSE_RATES } from "@/domains/calculators/lib/data/tax/expense-rates";
import { calculateFreelancerTax } from "@/domains/calculators/lib/calculators/tax/freelancer-tax";
import { estimatePrepaidTax, estimateNationalPension, determineExpenseRateType } from "@/domains/calculators/lib/calculators/tax/auto-estimate";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";

const industryOptions = EXPENSE_RATES.map((e) => ({ value: e.code, label: e.name }));

export default function WithholdingRefundPage() {
  const [revenue, setRevenue] = useState<number | undefined>();
  const [industryCode, setIndustryCode] = useState<string | undefined>();
  const [dependents, setDependents] = useState(1);

  // 마운트 시점에 URL 공유 파라미터를 복원하는 의도적 패턴이라 effect에서 setState한다.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    if (p.revenue) setRevenue(Number(p.revenue));
    if (p.industryCode) setIndustryCode(p.industryCode);
    if (p.dependents) setDependents(Number(p.dependents));
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const industry = industryCode ? EXPENSE_RATES.find((e) => e.code === industryCode) : undefined;

  const result = useMemo(() => {
    if (!revenue || !industry) return null;
    const totalRevenue = revenue * 10_000;
    const expenseRateType = determineExpenseRateType(totalRevenue, industry.threshold);
    const prepaid = estimatePrepaidTax(totalRevenue);
    const income = totalRevenue - totalRevenue * (expenseRateType === "simple" ? industry.simpleRate : industry.standardRate) / 100;

    return calculateFreelancerTax({
      totalRevenue,
      expenseRateType,
      simpleRate: industry.simpleRate,
      standardRate: industry.standardRate,
      dependents,
      prepaidTax: prepaid,
      nationalPension: estimateNationalPension(income),
      healthInsurance: 0,
      otherDeductions: 0,
    });
  }, [revenue, industry, dependents]);

  const prepaid = revenue ? estimatePrepaidTax(revenue * 10_000) : 0;

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">3.3% 원천징수 환급 계산기</h1>
        <p className="text-muted-foreground">
          세금 신고 전에, 환급액을 무료로 미리 확인하세요. 프리랜서 3.3% 원천징수 환급금을 바로 계산합니다.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-1/2 space-y-4">
          <NumberInput label="연간 총수입" value={revenue} onChange={setRevenue} suffix="만원" placeholder="예: 5000" />
          <SearchableDropdown label="업종" options={industryOptions} value={industryCode} onChange={setIndustryCode} placeholder="업종 검색" />
          <StepperInput label="부양가족 수 (본인 포함)" value={dependents} onChange={setDependents} min={1} max={10} />
        </div>

        <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
          {result ? (
            <>
              {/* Hero refund card */}
              <Card className={result.isRefund ? "border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-950/50" : "border-red-200 dark:border-red-800 bg-red-50/50 dark:bg-red-950/50"}>
                <CardContent className="py-6 space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">원천징수액 (3.3%)</span>
                    <span className="font-medium">{prepaid.toLocaleString("ko-KR")}원</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">실제 부담 세금</span>
                    <span className="font-medium">{result.totalTax.toLocaleString("ko-KR")}원</span>
                  </div>
                  <div className="border-t pt-3">
                    <p className="text-sm text-muted-foreground mb-1">
                      {result.isRefund ? "예상 환급액" : "추가 납부액"}
                    </p>
                    <p className={`text-3xl font-bold ${result.isRefund ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}>
                      {result.isRefund ? "+" : ""}{result.refundOrPayment.toLocaleString("ko-KR")}원
                    </p>
                  </div>
                </CardContent>
              </Card>

              <TaxServiceComparison refundAmount={result.refundOrPayment} />

              <BreakdownTable
                title="간소화 분해표"
                rows={[
                  { label: "총수입", value: revenue! * 10_000 },
                  { label: "원천징수액 (3.3%)", value: prepaid },
                  { label: "(-) 경비", value: result.expenses, indent: true },
                  { label: "= 소득금액", value: result.income, highlight: true },
                  { label: "(-) 공제", value: result.totalDeduction, indent: true },
                  { label: "= 과세표준", value: result.taxableIncome, highlight: true },
                  { label: "결정세액 (소득세+지방세)", value: result.totalTax, highlight: true },
                  { label: "원천징수 - 결정세액", value: Math.abs(result.refundOrPayment), highlight: true },
                ]}
              />


              <Link href="/calculators" className="text-sm text-blue-600 dark:text-blue-400 hover:underline block mt-4">
                공제 항목까지 반영해서 정확하게 →
              </Link>
            </>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">총수입과 업종을 입력하면 환급액이 표시됩니다</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
