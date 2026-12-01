"use client";

import { decodeShareParams } from "@/domains/calculators/lib/shared";
import { useState, useMemo, useEffect } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import StepperInput from "@/domains/calculators/components/StepperInput";
import BreakdownTable from "@/domains/calculators/components/BreakdownTable";
import { calculateSalaryNet } from "@/domains/calculators/lib/calculators/tax/salary-net";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";

export default function SalaryNetPage() {
  const [annualSalary, setAnnualSalary] = useState<number | undefined>();
  const [dependents, setDependents] = useState(1);
  const [nonTaxAllowance, setNonTaxAllowance] = useState<number | undefined>(20);

  // 마운트 시점에 URL 공유 파라미터를 복원하는 의도적 패턴이라 effect에서 setState한다.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    if (p.annualSalary) setAnnualSalary(Number(p.annualSalary));
    if (p.dependents) setDependents(Number(p.dependents));
    if (p.nonTaxAllowance) setNonTaxAllowance(Number(p.nonTaxAllowance));
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const result = useMemo(() => {
    if (!annualSalary) return null;
    return calculateSalaryNet({
      annualSalary: annualSalary * 10_000,
      dependents,
      nonTaxAllowance: (nonTaxAllowance ?? 20) * 10_000,
    });
  }, [annualSalary, dependents, nonTaxAllowance]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">연봉 실수령액 계산기</h1>
        <p className="text-muted-foreground">
          연봉을 입력하면 4대보험과 소득세를 공제한 월·연 실수령액을 계산합니다.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-1/2 space-y-4">
          <NumberInput
            label="연봉 (세전)"
            value={annualSalary}
            onChange={setAnnualSalary}
            suffix="만원"
          />
          <StepperInput
            label="부양가족 수 (본인 포함)"
            value={dependents}
            onChange={setDependents}
            min={1}
            max={10}
          />
          <NumberInput
            label="비과세 수당 (식대 등)"
            value={nonTaxAllowance}
            onChange={setNonTaxAllowance}
            suffix="만원"
            helpText="기본: 20만원 (식대)"
          />
        </div>

        <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
          {result ? (
            <>
              <Card className="border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-950/50">
                <CardContent className="py-6">
                  <p className="text-sm text-muted-foreground mb-1">월 실수령액</p>
                  <p className="text-3xl font-bold text-green-600 dark:text-green-400">
                    {result.monthlyNet.toLocaleString("ko-KR")}원
                  </p>
                  <p className="text-sm text-muted-foreground mt-2">
                    연 실수령 {result.annualNet.toLocaleString("ko-KR")}원 · 공제율{" "}
                    {result.deductionRate}%
                  </p>
                </CardContent>
              </Card>

              <BreakdownTable
                title="월 공제 상세"
                defaultOpen={true}
                rows={[
                  { label: "과세 표준 (월)", value: result.taxableMonthly },
                  { label: "소득세", value: result.monthlyIncomeTax },
                  { label: "지방소득세", value: result.monthlyLocalTax },
                  { label: "국민연금", value: result.monthlyInsurance.pension },
                  { label: "건강보험", value: result.monthlyInsurance.health },
                  {
                    label: "장기요양보험",
                    value: result.monthlyInsurance.longTermCare,
                  },
                  {
                    label: "고용보험",
                    value: result.monthlyInsurance.employment,
                  },
                  {
                    label: "= 총 공제액",
                    value: result.totalDeduction,
                    highlight: true,
                  },
                ]}
              />

              <Card>
                <CardContent className="py-4">
                  <p className="text-sm text-muted-foreground">
                    ※ 월 할 계산 근사치. 간편세액(2025 기준) + 4대보험(2026) 적용.
                    연말정산 누진세·세액공제는 미반영.
                  </p>
                </CardContent>
              </Card>

              <Link
                href="/tax"
                className="text-sm text-blue-600 dark:text-blue-400 hover:underline block mt-4"
              >
                다른 세금 계산기 →
              </Link>
            </>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">
                연봉을 입력하면 실수령액이 표시됩니다
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
