"use client";

import { decodeShareParams } from "@/domains/calculators/lib/shared";

import { useState, useMemo, useEffect } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import StepperInput from "@/domains/calculators/components/StepperInput";
import BreakdownTable from "@/domains/calculators/components/BreakdownTable";
import { calculateUnemployment } from "@/domains/calculators/lib/calculators/tax/unemployment-calc";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import Link from "next/link";

const SERVICE_PERIOD_LABELS: Record<string, string> = {
  under1: "1년 미만",
  "1to3": "1~3년",
  "3to5": "3~5년",
  "5to10": "5~10년",
  over10: "10년 이상",
};

export default function UnemploymentBenefitPage() {
  const [separationDate, setSeparationDate] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [isDisabled, setIsDisabled] = useState(false);
  const [insuranceYears, setInsuranceYears] = useState(3);
  const [threeMonthWages, setThreeMonthWages] = useState<number | undefined>();
  const [dailyWorkHours, setDailyWorkHours] = useState(8);

  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    // 공유 링크 파라미터는 마운트 시 한 번만 URL에서 state로 복원하는 의도적 패턴이라 effect 내 setState를 허용한다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (p.separationDate) setSeparationDate(p.separationDate);
    if (p.birthDate) setBirthDate(p.birthDate);
    if (p.isDisabled) setIsDisabled(p.isDisabled === "true");
    if (p.insuranceYears) setInsuranceYears(Number(p.insuranceYears));
    if (p.threeMonthWages) setThreeMonthWages(Number(p.threeMonthWages));
    if (p.dailyWorkHours) setDailyWorkHours(Number(p.dailyWorkHours));
  }, []);

  const result = useMemo(() => {
    if (!separationDate || !birthDate || !threeMonthWages) return null;
    return calculateUnemployment({
      separationDate,
      birthDate,
      isDisabled,
      insuranceYears,
      threeMonthWages: threeMonthWages * 10_000,
      dailyWorkHours,
    });
  }, [separationDate, birthDate, isDisabled, insuranceYears, threeMonthWages, dailyWorkHours]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">실업급여 계산기</h1>
        <p className="text-muted-foreground">
          퇴직 후 받을 수 있는 구직급여(실업급여) 수급액을 계산합니다. 소정급여일수와 상·하한액을 반영합니다.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-1/2 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="separationDate" className="text-sm font-medium">퇴직일</Label>
            <input
              id="separationDate"
              type="date"
              value={separationDate}
              onChange={(e) => setSeparationDate(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="birthDate" className="text-sm font-medium">생년월일</Label>
            <input
              id="birthDate"
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={isDisabled}
                onChange={(e) => setIsDisabled(e.target.checked)}
                className="h-4 w-4 rounded border-input"
              />
              장애인 여부
            </label>
          </div>
          <StepperInput
            label="고용보험 가입기간"
            value={insuranceYears}
            onChange={setInsuranceYears}
            min={0}
            max={30}
            suffix="년"
          />
          <NumberInput
            label="퇴직 전 3개월 임금 총액"
            value={threeMonthWages}
            onChange={setThreeMonthWages}
            suffix="만원"
            helpText="세전 급여(상여금 제외) 3개월치 합계"
          />
          <StepperInput
            label="1일 소정근로시간"
            value={dailyWorkHours}
            onChange={setDailyWorkHours}
            min={1}
            max={12}
            suffix="시간"
          />
        </div>

        <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
          {result ? (
            <>
              {/* Total benefit hero */}
              <Card className="border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-950/50">
                <CardContent className="py-6">
                  <p className="text-sm text-muted-foreground mb-1">총 수급 예상액</p>
                  <p className="text-3xl font-bold text-green-600 dark:text-green-400">
                    {result.totalBenefit.toLocaleString("ko-KR")}원
                  </p>
                  <p className="text-sm text-muted-foreground mt-2">
                    구직급여일액 {result.dailyBenefit.toLocaleString("ko-KR")}원 × {result.benefitDays}일
                  </p>
                </CardContent>
              </Card>

              {/* Monthly equivalent */}
              <Card>
                <CardContent className="py-4">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">월 환산 금액 (30일)</span>
                    <span className="text-lg font-bold">
                      {result.monthlyBenefit.toLocaleString("ko-KR")}원
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Daily benefit with cap badge */}
              <Card>
                <CardContent className="py-4">
                  <p className="text-sm font-semibold mb-3">구직급여일액</p>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">구직급여일액</span>
                      <div className="flex items-center gap-2">
                        <span className="font-bold">
                          {result.dailyBenefit.toLocaleString("ko-KR")}원
                        </span>
                        {result.appliedCap === "max" && (
                          <Badge variant="destructive">상한액 적용됨</Badge>
                        )}
                        {result.appliedCap === "min" && (
                          <Badge variant="secondary">하한액 적용됨</Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">소정급여일수</span>
                      <span className="font-bold">{result.benefitDays}일</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">나이 구분</span>
                      <span>{result.ageGroup === "over50OrDisabled" ? "50세 이상 / 장애인" : "50세 미만"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">가입기간 구간</span>
                      <span>{SERVICE_PERIOD_LABELS[result.servicePeriod]}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Breakdown */}
              <BreakdownTable
                title="상세 계산 과정"
                defaultOpen={true}
                rows={[
                  { label: "퇴직 전 3개월 임금 총액", value: threeMonthWages! * 10_000 },
                  { label: "평균임금 (÷91일)", value: result.avgDailyWage },
                  { label: "구직급여일액 (×60%)", value: result.rawDailyBenefit },
                  { label: `상한액 (${result.dailyMax.toLocaleString("ko-KR")}원)`, value: result.dailyMax },
                  { label: `하한액 (${result.dailyMin.toLocaleString("ko-KR")}원)`, value: result.dailyMin },
                  { label: "= 적용 구직급여일액", value: result.dailyBenefit, highlight: true },
                  { label: `× 소정급여일수 (${result.benefitDays}일)`, value: result.benefitDays },
                  { label: "= 총 수급 예상액", value: result.totalBenefit, highlight: true },
                ]}
              />


              <Link href="/tax/severance-pay" className="text-sm text-blue-600 dark:text-blue-400 hover:underline block mt-4">
                퇴직금도 계산해 보세요 →
              </Link>
            </>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">퇴직일, 생년월일, 3개월 임금을 입력하면 결과가 표시됩니다</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
