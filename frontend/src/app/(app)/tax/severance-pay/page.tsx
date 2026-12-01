"use client";

import { decodeShareParams } from "@/domains/calculators/lib/shared";

import { useState, useMemo, useEffect } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import BreakdownTable from "@/domains/calculators/components/BreakdownTable";
import { calculateSeverance } from "@/domains/calculators/lib/calculators/tax/severance-calc";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import Link from "next/link";

export default function SeverancePayPage() {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [monthlySalary, setMonthlySalary] = useState<number | undefined>();
  const [monthlyFixedAllowance, setMonthlyFixedAllowance] = useState<number | undefined>();
  const [yearlyBonus, setYearlyBonus] = useState<number | undefined>();
  const [yearlyAnnualLeaveAllowance, setYearlyAnnualLeaveAllowance] = useState<number | undefined>();
  const [monthlyOvertimePay, setMonthlyOvertimePay] = useState<number | undefined>();

  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    // 공유 링크 파라미터는 마운트 시 한 번만 URL에서 state로 복원하는 의도적 패턴이라 effect 내 setState를 허용한다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (p.startDate) setStartDate(p.startDate);
    if (p.endDate) setEndDate(p.endDate);
    if (p.monthlySalary) setMonthlySalary(Number(p.monthlySalary));
    if (p.monthlyFixedAllowance) setMonthlyFixedAllowance(Number(p.monthlyFixedAllowance));
    if (p.yearlyBonus) setYearlyBonus(Number(p.yearlyBonus));
    if (p.yearlyAnnualLeaveAllowance) setYearlyAnnualLeaveAllowance(Number(p.yearlyAnnualLeaveAllowance));
    if (p.monthlyOvertimePay) setMonthlyOvertimePay(Number(p.monthlyOvertimePay));
  }, []);

  const result = useMemo(() => {
    if (!startDate || !endDate || !monthlySalary) return null;
    return calculateSeverance({
      startDate,
      endDate,
      monthlySalary: monthlySalary * 10_000,
      monthlyFixedAllowance: (monthlyFixedAllowance ?? 0) * 10_000,
      yearlyBonus: (yearlyBonus ?? 0) * 10_000,
      yearlyAnnualLeaveAllowance: (yearlyAnnualLeaveAllowance ?? 0) * 10_000,
      monthlyOvertimePay: (monthlyOvertimePay ?? 0) * 10_000,
    });
  }, [startDate, endDate, monthlySalary, monthlyFixedAllowance, yearlyBonus, yearlyAnnualLeaveAllowance, monthlyOvertimePay]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">퇴직금 계산기</h1>
        <p className="text-muted-foreground">
          입사일·퇴직일과 급여 정보를 입력하면 퇴직금과 퇴직소득세를 자동 계산합니다.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-1/2 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="startDate" className="text-sm font-medium">입사일</Label>
            <input
              id="startDate"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="endDate" className="text-sm font-medium">퇴직일</Label>
            <input
              id="endDate"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
          <NumberInput label="월 기본급 (세전)" value={monthlySalary} onChange={setMonthlySalary} suffix="만원" />
          <NumberInput label="월 고정수당" value={monthlyFixedAllowance} onChange={setMonthlyFixedAllowance} suffix="만원" helpText="직책수당, 자격수당 등" />
          <NumberInput label="연간 상여금" value={yearlyBonus} onChange={setYearlyBonus} suffix="만원" helpText="연간 총액 (설·추석 등)" />
          <NumberInput label="연간 연차수당" value={yearlyAnnualLeaveAllowance} onChange={setYearlyAnnualLeaveAllowance} suffix="만원" helpText="미사용 연차 보상금 연간 총액" />
          <NumberInput label="월 시간외수당" value={monthlyOvertimePay} onChange={setMonthlyOvertimePay} suffix="만원" helpText="야근·휴일근무 수당" />
        </div>

        <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
          {result ? (
            <>
              {/* Net severance hero */}
              <Card className="border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-950/50">
                <CardContent className="py-6">
                  <p className="text-sm text-muted-foreground mb-1">퇴직금 실수령액</p>
                  <p className="text-3xl font-bold text-green-600 dark:text-green-400">
                    {result.netSeverancePay.toLocaleString("ko-KR")}원
                  </p>
                  <p className="text-sm text-muted-foreground mt-2">
                    퇴직금 {result.severancePay.toLocaleString("ko-KR")}원 중 세금 {result.totalTax.toLocaleString("ko-KR")}원 공제
                  </p>
                </CardContent>
              </Card>

              {/* Severance pay breakdown */}
              <BreakdownTable
                title="퇴직금 계산 상세"
                defaultOpen={true}
                rows={[
                  { label: "재직일수", value: result.totalDays },
                  { label: "근속연수 (세금용)", value: result.yearsOfService },
                  { label: "3개월 역일수", value: result.threeMonthDays },
                  { label: "3개월 임금 합계", value: result.threeMonthWages },
                  { label: "1일 평균임금", value: result.dailyAvgWage },
                  { label: "= 퇴직금", value: result.severancePay, highlight: true },
                ]}
              />

              {/* Retirement income tax breakdown */}
              <BreakdownTable
                title="퇴직소득세 상세"
                defaultOpen={true}
                rows={[
                  { label: "퇴직소득", value: result.retirementIncome },
                  { label: "근속연수공제", value: result.serviceYearDeduction },
                  { label: "환산급여", value: result.convertedSalary },
                  { label: "환산급여공제", value: result.convertedSalaryDeduction },
                  { label: "과세표준", value: result.taxBase },
                  { label: "환산산출세액", value: result.convertedTax },
                  { label: "퇴직소득세", value: result.retirementIncomeTax },
                  { label: "지방소득세", value: result.localIncomeTax },
                  { label: "= 총 세금", value: result.totalTax, highlight: true },
                ]}
              />


              <Link href="/tax/bonus" className="text-sm text-blue-600 dark:text-blue-400 hover:underline block mt-4">
                성과급 실수령액도 계산해보세요 →
              </Link>
            </>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">입사일, 퇴직일, 월급을 입력하면 퇴직금이 표시됩니다</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
