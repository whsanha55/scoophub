"use client";

import { decodeShareParams } from "@/domains/calculators/lib/shared";

import { useState, useMemo, useEffect } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import StepperInput from "@/domains/calculators/components/StepperInput";
import BreakdownTable from "@/domains/calculators/components/BreakdownTable";
import { calculateBonusTax } from "@/domains/calculators/lib/calculators/tax/bonus-tax";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";

export default function PerformanceBonusPage() {
  const [monthlySalary, setMonthlySalary] = useState<number | undefined>();
  const [bonusAmount, setBonusAmount] = useState<number | undefined>();
  const [dependents, setDependents] = useState(1);
  const [nonTaxAllowance, setNonTaxAllowance] = useState<number | undefined>(20);

  // 마운트 시점에 URL 공유 파라미터를 복원하는 의도적 패턴이라 effect에서 setState한다.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    if (p.monthlySalary) setMonthlySalary(Number(p.monthlySalary));
    if (p.bonusAmount) setBonusAmount(Number(p.bonusAmount));
    if (p.dependents) setDependents(Number(p.dependents));
    if (p.nonTaxAllowance) setNonTaxAllowance(Number(p.nonTaxAllowance));
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const result = useMemo(() => {
    if (!monthlySalary || !bonusAmount) return null;
    return calculateBonusTax({
      monthlySalary: monthlySalary * 10_000,
      bonusAmount: bonusAmount * 10_000,
      dependents,
      nonTaxAllowance: (nonTaxAllowance ?? 20) * 10_000,
    });
  }, [monthlySalary, bonusAmount, dependents, nonTaxAllowance]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">성과급 계산기</h1>
        <p className="text-muted-foreground">
          성과급·상여금의 실수령액을 계산합니다. 세금과 4대보험 공제를 한눈에 확인하세요.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-1/2 space-y-4">
          <NumberInput label="월 기본급 (세전)" value={monthlySalary} onChange={setMonthlySalary} suffix="만원" />
          <NumberInput label="성과급 금액" value={bonusAmount} onChange={setBonusAmount} suffix="만원" />
          <StepperInput label="부양가족 수 (본인 포함)" value={dependents} onChange={setDependents} min={1} max={10} />
          <NumberInput label="비과세 수당 (식대 등)" value={nonTaxAllowance} onChange={setNonTaxAllowance} suffix="만원" helpText="기본: 20만원 (식대)" />
        </div>

        <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
          {result ? (
            <>
              {/* Net bonus hero */}
              <Card className="border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-950/50">
                <CardContent className="py-6">
                  <p className="text-sm text-muted-foreground mb-1">성과급 실수령액</p>
                  <p className="text-3xl font-bold text-green-600 dark:text-green-400">
                    {result.netBonus.toLocaleString("ko-KR")}원
                  </p>
                  <p className="text-sm text-muted-foreground mt-2">
                    성과급 {(bonusAmount! * 10_000).toLocaleString()}원 중 공제 {result.bonusDeductions.toLocaleString()}원 ({result.deductionRate}%)
                  </p>
                </CardContent>
              </Card>

              {/* Tax breakdown */}
              <BreakdownTable
                title="성과급 공제 상세"
                defaultOpen={true}
                rows={[
                  { label: "소득세", value: result.bonusIncomeTax },
                  { label: "지방소득세", value: result.bonusLocalTax },
                  { label: "국민연금", value: result.bonusInsurance.pension },
                  { label: "건강보험", value: result.bonusInsurance.health },
                  { label: "장기요양보험", value: result.bonusInsurance.longTermCare },
                  { label: "고용보험", value: result.bonusInsurance.employment },
                  { label: "= 총 공제액", value: result.bonusDeductions, highlight: true },
                ]}
              />

              {/* Monthly comparison */}
              <Card>
                <CardContent className="py-4">
                  <p className="text-sm font-semibold mb-3">월별 비교</p>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">평소 월 실수령액</span>
                      <span>{result.normalNetPay.toLocaleString("ko-KR")}원</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">성과급 지급 월 실수령액</span>
                      <span className="font-bold">{result.bonusMonthNetPay.toLocaleString("ko-KR")}원</span>
                    </div>
                    <div className="flex justify-between border-t pt-2">
                      <span className="font-medium">차이</span>
                      <span className="font-bold text-green-600 dark:text-green-400">
                        +{result.netBonus.toLocaleString("ko-KR")}원
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>


              <Link href="/tax/combined-income" className="text-sm text-blue-600 dark:text-blue-400 hover:underline block mt-4">
                부업 소득도 있나요? →
              </Link>
            </>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">월급과 성과급을 입력하면 실수령액이 표시됩니다</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
