"use client";

import { decodeShareParams } from "@/domains/calculators/lib/shared";

import { useState, useMemo, useEffect } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import StepperInput from "@/domains/calculators/components/StepperInput";
import ResultCard from "@/domains/calculators/components/ResultCard";
import BreakdownTable from "@/domains/calculators/components/BreakdownTable";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  COMPOUND_FREQUENCY_LABELS,
  INTEREST_TAX_LABELS,
  type CompoundFrequency,
  type InterestTaxType,
} from "@/domains/calculators/lib/data/tax/interest-tax-data";
import { calculateCompoundInterest } from "@/domains/calculators/lib/calculators/tax/compound-interest-calc";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

function formatAmount(value: number): string {
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(1)}억`;
  if (value >= 10_000) return `${Math.round(value / 10_000).toLocaleString()}만`;
  return value.toLocaleString();
}

export default function CompoundInterestPage() {
  const [principal, setPrincipal] = useState<number | undefined>();
  const [monthlyDeposit, setMonthlyDeposit] = useState<number | undefined>();
  const [annualRate, setAnnualRate] = useState<number | undefined>();
  const [months, setMonths] = useState(12);
  const [compoundFrequency, setCompoundFrequency] = useState<CompoundFrequency>("monthly");
  const [taxType, setTaxType] = useState<InterestTaxType>("normal");
  const [inflationRate, setInflationRate] = useState<number | undefined>();

  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    // 공유 링크 파라미터는 마운트 시 한 번만 URL에서 state로 복원하는 의도적 패턴이라 effect 내 setState를 허용한다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (p.principal) setPrincipal(Number(p.principal));
    if (p.monthlyDeposit) setMonthlyDeposit(Number(p.monthlyDeposit));
    if (p.annualRate) setAnnualRate(Number(p.annualRate));
    if (p.months) setMonths(Number(p.months));
    if (p.compoundFrequency) setCompoundFrequency(p.compoundFrequency as CompoundFrequency);
    if (p.taxType) setTaxType(p.taxType as InterestTaxType);
    if (p.inflationRate) setInflationRate(Number(p.inflationRate));
  }, []);

  const result = useMemo(() => {
    if (annualRate === undefined || annualRate < 0) return null;
    if ((principal === undefined || principal === 0) && (monthlyDeposit === undefined || monthlyDeposit === 0)) return null;

    return calculateCompoundInterest({
      principal: (principal ?? 0) * 10_000,
      monthlyDeposit: (monthlyDeposit ?? 0) * 10_000,
      annualRate,
      months,
      compoundFrequency,
      taxType,
      inflationRate: inflationRate !== undefined && inflationRate > 0 ? inflationRate : undefined,
    });
  }, [principal, monthlyDeposit, annualRate, months, compoundFrequency, taxType, inflationRate]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">복리 적금 이자 계산기</h1>
        <p className="text-muted-foreground">
          적금 이자를 복리·단리로 비교하고, 세후 실수령액과 인플레이션 반영 실질 수익률을 계산합니다.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        {/* Input form */}
        <div className="w-full md:w-1/2 space-y-4">
          <NumberInput
            label="초기 원금"
            value={principal}
            onChange={setPrincipal}
            suffix="만원"
          />
          <NumberInput
            label="월 적립액"
            value={monthlyDeposit}
            onChange={setMonthlyDeposit}
            suffix="만원"
          />
          <NumberInput
            label="연이율"
            value={annualRate}
            onChange={setAnnualRate}
            suffix="%"
            placeholder="3.5"
          />
          <StepperInput
            label="기간"
            value={months}
            onChange={setMonths}
            suffix="개월"
            min={1}
            max={120}
          />

          <div className="space-y-1.5">
            <p className="text-sm font-medium">복리 주기</p>
            <Tabs
              value={compoundFrequency}
              onValueChange={(v) => setCompoundFrequency(v as CompoundFrequency)}
            >
              <TabsList className="w-full">
                {(Object.entries(COMPOUND_FREQUENCY_LABELS) as [CompoundFrequency, string][]).map(
                  ([key, label]) => (
                    <TabsTrigger key={key} value={key} className="flex-1">
                      {label}
                    </TabsTrigger>
                  )
                )}
              </TabsList>
            </Tabs>
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-medium">과세 유형</p>
            <Tabs
              value={taxType}
              onValueChange={(v) => setTaxType(v as InterestTaxType)}
            >
              <TabsList className="w-full">
                {(Object.entries(INTEREST_TAX_LABELS) as [InterestTaxType, string][]).map(
                  ([key, label]) => (
                    <TabsTrigger key={key} value={key} className="flex-1 text-xs">
                      {label}
                    </TabsTrigger>
                  )
                )}
              </TabsList>
            </Tabs>
          </div>

          <NumberInput
            label="인플레이션율 (선택)"
            value={inflationRate}
            onChange={setInflationRate}
            suffix="%"
            placeholder="0"
            helpText="미입력 시 반영하지 않음"
          />
        </div>

        {/* Results */}
        <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
          {result ? (
            <>
              <ResultCard
                label="최종 수령액 (세후)"
                amount={result.finalAmount}
                size="large"
              />

              <BreakdownTable
                title="핵심 요약"
                defaultOpen={true}
                rows={[
                  { label: "총 납입액", value: result.totalDeposit },
                  { label: "세전 이자", value: result.totalInterestBeforeTax },
                  { label: "세금", value: result.tax },
                  { label: "세후 이자", value: result.totalInterestAfterTax, highlight: true },
                  { label: `실질 수익률`, value: result.effectiveRate },
                ]}
              />

              {/* Simple vs compound comparison */}
              <Card>
                <CardContent className="py-4">
                  <p className="text-sm font-medium mb-3">단리 vs 복리 비교</p>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between text-muted-foreground">
                      <span>단리 세후 이자</span>
                      <span>{result.simpleInterestTotal.toLocaleString("ko-KR")}원</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>복리 세후 이자</span>
                      <span>{result.totalInterestAfterTax.toLocaleString("ko-KR")}원</span>
                    </div>
                    <div className="flex justify-between font-bold border-t pt-2">
                      <span>복리 이점</span>
                      <span className="text-green-600 dark:text-green-400">
                        +{result.compoundAdvantage.toLocaleString("ko-KR")}원
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Inflation adjusted */}
              {result.realFinalAmount !== undefined && result.realEffectiveRate !== undefined && (
                <Card>
                  <CardContent className="py-4">
                    <p className="text-sm font-medium mb-3">인플레이션 반영 실질 가치</p>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between text-muted-foreground">
                        <span>명목 수령액</span>
                        <span>{result.finalAmount.toLocaleString("ko-KR")}원</span>
                      </div>
                      <div className="flex justify-between font-bold">
                        <span>실질 가치</span>
                        <span>{result.realFinalAmount.toLocaleString("ko-KR")}원</span>
                      </div>
                      <div className="flex justify-between text-muted-foreground">
                        <span>실질 수익률</span>
                        <span>{result.realEffectiveRate}%</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Monthly balance chart */}
              {result.monthlyBreakdown.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">월별 잔고 추이</p>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={result.monthlyBreakdown}
                        margin={{ top: 5, right: 10, left: 10, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis
                          dataKey="month"
                          fontSize={11}
                          tickFormatter={(v) => `${v}월`}
                        />
                        <YAxis
                          fontSize={11}
                          tickFormatter={(v) => formatAmount(v)}
                        />
                        <Tooltip
                          formatter={(value, name) => [
                            `${Number(value).toLocaleString("ko-KR")}원`,
                            name === "deposit" ? "누적 납입" : "누적 이자",
                          ]}
                          labelFormatter={(label) => `${label}개월`}
                        />
                        <Area
                          type="monotone"
                          dataKey="deposit"
                          stackId="1"
                          stroke="var(--chart-1)"
                          fill="var(--chart-1)" fillOpacity={0.4}
                          name="deposit"
                        />
                        <Area
                          type="monotone"
                          dataKey="interest"
                          stackId="1"
                          stroke="var(--chart-2)"
                          fill="var(--chart-2)" fillOpacity={0.4}
                          name="interest"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <span className="inline-block w-3 h-3 rounded-sm bg-[#93c5fd]" />
                      누적 납입
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="inline-block w-3 h-3 rounded-sm bg-[#86efac]" />
                      누적 이자
                    </span>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">
                원금 또는 적립액과 연이율을 입력하면 결과가 표시됩니다
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
