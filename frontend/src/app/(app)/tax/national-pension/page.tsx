"use client";

import { decodeShareParams } from "@/domains/calculators/lib/shared";

import { useState, useMemo, useEffect } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import StepperInput from "@/domains/calculators/components/StepperInput";
import ResultCard from "@/domains/calculators/components/ResultCard";
import BreakdownTable from "@/domains/calculators/components/BreakdownTable";
import { calculatePension } from "@/domains/calculators/lib/calculators/tax/pension-calc";
import { Card, CardContent } from "@/components/ui/card";

const CURRENT_YEAR = new Date().getFullYear();

export default function PensionPage() {
  const [birthYear, setBirthYear] = useState<number | undefined>();
  const [monthlyIncome, setMonthlyIncome] = useState<number | undefined>();
  const [contributionYears, setContributionYears] = useState(10);

  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    // 공유 링크 파라미터는 마운트 시 한 번만 URL에서 state로 복원하는 의도적 패턴이라 effect 내 setState를 허용한다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (p.birthYear) setBirthYear(Number(p.birthYear));
    if (p.monthlyIncome) setMonthlyIncome(Number(p.monthlyIncome));
    if (p.contributionYears) setContributionYears(Number(p.contributionYears));
  }, []);

  const result = useMemo(() => {
    if (!birthYear || !monthlyIncome) return null;
    const currentAge = CURRENT_YEAR - birthYear;
    if (currentAge <= 0) return null;
    return calculatePension({
      birthYear,
      currentAge,
      monthlyIncome: monthlyIncome * 10_000,
      contributionMonths: contributionYears * 12,
    });
  }, [birthYear, monthlyIncome, contributionYears]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">국민연금 수령액 계산기</h1>
        <p className="text-muted-foreground">
          출생연도와 월소득을 입력하면 국민연금 예상 수령액을 계산합니다. 조기수령·연기수령 비교와 손익분기점까지 확인하세요.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        {/* Input form (left) */}
        <div className="w-full md:w-1/2 space-y-4">
          <NumberInput
            label="출생연도"
            value={birthYear}
            onChange={setBirthYear}
            suffix="년"
            placeholder="1980"
          />
          <NumberInput
            label="현재 월소득"
            value={monthlyIncome}
            onChange={setMonthlyIncome}
            suffix="만원"
          />
          <StepperInput
            label="현재까지 납입 기간"
            value={contributionYears}
            onChange={setContributionYears}
            min={0}
            max={40}
            suffix="년"
          />
        </div>

        {/* Results (right) */}
        <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
          {result ? (
            <>
              {/* Main result */}
              <ResultCard
                label="예상 월 수령액"
                amount={result.normalMonthlyPension}
                size="large"
              />

              {/* Basic info breakdown */}
              <BreakdownTable
                title="기본 정보"
                defaultOpen={true}
                rows={[
                  { label: "수급개시연령", value: result.retirementAge },
                  { label: "총 가입기간 (개월)", value: result.totalContributionMonths },
                  { label: "월 보험료 (본인 부담)", value: result.monthlyContribution },
                  { label: "총 납입액", value: result.totalContributions, highlight: true },
                ]}
              />

              {/* Early / Normal / Delayed comparison table */}
              <Card>
                <CardContent className="py-4">
                  <p className="text-sm font-semibold mb-3">조기 / 정상 / 연기 수령 비교</p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-muted-foreground">
                          <th className="text-left py-2 pr-2">구분</th>
                          <th className="text-right py-2 px-2">나이</th>
                          <th className="text-right py-2 px-2">증감률</th>
                          <th className="text-right py-2 pl-2">월 수령액</th>
                        </tr>
                      </thead>
                      <tbody>
                        {/* Early pensions (5 -> 1 year) */}
                        {[...result.earlyPensions].reverse().map((ep) => (
                          <tr key={`early-${ep.years}`} className="border-b">
                            <td className="py-2 pr-2 text-muted-foreground">조기 {ep.years}년</td>
                            <td className="text-right py-2 px-2">{ep.age}세</td>
                            <td className="text-right py-2 px-2 text-red-500">
                              -{(ep.reductionRate * 100).toFixed(0)}%
                            </td>
                            <td className="text-right py-2 pl-2">
                              {ep.monthlyAmount.toLocaleString("ko-KR")}원
                            </td>
                          </tr>
                        ))}

                        {/* Normal pension (highlighted) */}
                        <tr className="border-b bg-green-50/50 dark:bg-green-950/50 font-bold">
                          <td className="py-2 pr-2">정상수령</td>
                          <td className="text-right py-2 px-2">{result.retirementAge}세</td>
                          <td className="text-right py-2 px-2">-</td>
                          <td className="text-right py-2 pl-2 text-green-600 dark:text-green-400">
                            {result.normalMonthlyPension.toLocaleString("ko-KR")}원
                          </td>
                        </tr>

                        {/* Delayed pensions (1 -> 5 years) */}
                        {result.delayedPensions.map((dp) => (
                          <tr key={`delay-${dp.years}`} className="border-b last:border-b-0">
                            <td className="py-2 pr-2 text-muted-foreground">연기 {dp.years}년</td>
                            <td className="text-right py-2 px-2">{dp.age}세</td>
                            <td className="text-right py-2 px-2 text-blue-500">
                              +{(dp.increaseRate * 100).toFixed(1)}%
                            </td>
                            <td className="text-right py-2 pl-2">
                              {dp.monthlyAmount.toLocaleString("ko-KR")}원
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              {/* Break-even point */}
              <Card>
                <CardContent className="py-4">
                  <p className="text-sm font-semibold mb-3">손익분기점 안내</p>
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <p>
                      <span className="font-medium text-foreground">조기수령(1년) vs 정상수령:</span>{" "}
                      약 <span className="font-bold text-foreground">{result.breakEvenAgeEarlyVsNormal}세</span> 이후부터
                      정상수령의 누적 수령액이 더 많아집니다.
                    </p>
                    <p>
                      <span className="font-medium text-foreground">정상수령 vs 연기수령(5년):</span>{" "}
                      약 <span className="font-bold text-foreground">{result.breakEvenAgeNormalVsDelay}세</span> 이후부터
                      연기수령의 누적 수령액이 더 많아집니다.
                    </p>
                    <p className="text-xs mt-2">
                      * 손익분기점은 물가상승률을 반영하지 않은 단순 누적 비교입니다.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">
                출생연도와 월소득을 입력하면 예상 연금액이 표시됩니다
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
