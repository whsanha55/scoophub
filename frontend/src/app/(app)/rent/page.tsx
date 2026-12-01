"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import NumberInput from "@/domains/calculators/components/NumberInput";
import { RATES } from "@/domains/calculators/lib/data/rent/rates";
import {
  compareJeonseVsWolse,
  type ComparisonInput,
  type ComparisonResult,
  generateSimulationData,
  calculateBreakEvenRent,
} from "@/domains/calculators/lib/calculators/rent/comparison";
import { formatNumber } from "@/domains/calculators/lib/rent-utils";

export default function RentHomePage() {
  // Common
  const [contractPeriod, setContractPeriod] = useState<1 | 2>(2);
  const [annualIncome, setAnnualIncome] = useState<number | undefined>();

  // Jeonse
  const [jeonseDeposit, setJeonseDeposit] = useState<number | undefined>();
  const [jeonseOwnCapital, setJeonseOwnCapital] = useState<number | undefined>();
  const [jeonseLoanRate, setJeonseLoanRate] = useState<number | undefined>(4.0);
  const [hasInsurance, setHasInsurance] = useState(true);
  const [insuranceRate, setInsuranceRate] = useState<number | undefined>(0.128);

  // Wolse
  const [wolseDeposit, setWolseDeposit] = useState<number | undefined>();
  const [monthlyRent, setMonthlyRent] = useState<number | undefined>();
  const [hasWolseLoan, setHasWolseLoan] = useState(false);
  const [wolseLoanRate, setWolseLoanRate] = useState<number | undefined>(4.0);

  const canCompare =
    jeonseDeposit != null &&
    jeonseDeposit > 0 &&
    jeonseOwnCapital != null &&
    wolseDeposit != null &&
    monthlyRent != null &&
    monthlyRent > 0;

  const input: ComparisonInput | null = useMemo(
    () =>
      canCompare
        ? {
            contractPeriodYears: contractPeriod,
            annualIncome: annualIncome ?? 0,
            jeonseDeposit: jeonseDeposit!,
            jeonseOwnCapital: jeonseOwnCapital!,
            jeonseLoanRate: jeonseLoanRate ?? 4.0,
            hasGuaranteeInsurance: hasInsurance,
            guaranteeInsuranceRate: insuranceRate ?? RATES.guaranteeInsuranceRate,
            wolseDeposit: wolseDeposit!,
            monthlyRent: monthlyRent!,
            hasWolseDepositLoan: hasWolseLoan,
            wolseLoanRate: wolseLoanRate ?? 4.0,
            applyTaxDeduction: "auto",
          }
        : null,
    [
      canCompare,
      contractPeriod,
      annualIncome,
      jeonseDeposit,
      jeonseOwnCapital,
      jeonseLoanRate,
      hasInsurance,
      insuranceRate,
      wolseDeposit,
      monthlyRent,
      hasWolseLoan,
      wolseLoanRate,
    ]
  );

  const result = useMemo(() => {
    if (!input) return null;
    return compareJeonseVsWolse(input);
  }, [input]);

  const months = contractPeriod * 12;

  const simData = useMemo(() => {
    if (!input) return [];
    return generateSimulationData(input, 20);
  }, [input]);

  const breakEvenRent = useMemo(() => {
    if (!input || simData.length === 0) return 0;
    return calculateBreakEvenRent(
      simData[0].jeonseTotalCost,
      input.wolseDeposit,
      input.annualIncome,
      input.contractPeriodYears
    );
  }, [input, simData]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">전세 vs 월세 비교 계산기</h1>
        <p className="text-muted-foreground">대출이자, 보증보험, 세액공제까지 반영한 2년 총비용 비교</p>
      </div>

      <div className="space-y-6">
        {/* Result Banner */}
        {result && <ResultBanner result={result} months={months} />}

        {/* Input Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Common + Jeonse */}
          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">공통 조건</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium">계약기간</Label>
                  <Select
                    value={String(contractPeriod)}
                    onValueChange={(v) => setContractPeriod(Number(v) as 1 | 2)}
                  >
                    <SelectTrigger><SelectValue>{(v) => `${v}년`}</SelectValue></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1년</SelectItem>
                      <SelectItem value="2">2년</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <NumberInput
                  label="총급여(연)"
                  value={annualIncome}
                  onChange={setAnnualIncome}
                  helpText="입력 시 세액공제 자동 반영"
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">전세 조건</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <NumberInput label="전세보증금" value={jeonseDeposit} onChange={setJeonseDeposit} />
                <NumberInput
                  label="자기자본"
                  value={jeonseOwnCapital}
                  onChange={setJeonseOwnCapital}
                  helpText={
                    jeonseDeposit && jeonseOwnCapital
                      ? `대출 필요금: ${formatNumber(Math.max(0, jeonseDeposit - jeonseOwnCapital))}만원`
                      : undefined
                  }
                />
                <NumberInput label="전세대출 금리" value={jeonseLoanRate} onChange={setJeonseLoanRate} suffix="%" />
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium">보증보험 가입</Label>
                  <Switch checked={hasInsurance} onCheckedChange={setHasInsurance} />
                </div>
                {hasInsurance && (
                  <NumberInput
                    label="보증보험 요율"
                    value={insuranceRate}
                    onChange={setInsuranceRate}
                    suffix="%"
                    helpText="HUG 기준 0.128%"
                  />
                )}
              </CardContent>
            </Card>
          </div>

          {/* Wolse */}
          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">월세 조건</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <NumberInput label="보증금" value={wolseDeposit} onChange={setWolseDeposit} />
                <NumberInput label="월세" value={monthlyRent} onChange={setMonthlyRent} />
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium">보증금 대출</Label>
                  <Switch checked={hasWolseLoan} onCheckedChange={setHasWolseLoan} />
                </div>
                {hasWolseLoan && (
                  <NumberInput label="대출 금리" value={wolseLoanRate} onChange={setWolseLoanRate} suffix="%" />
                )}
              </CardContent>
            </Card>

            {/* Cost Breakdown */}
            {result && <CostBreakdownTable result={result} months={months} />}
          </div>
        </div>

        {/* Simulation info */}
        {result && (
          <>
            {breakEvenRent > 0 && (
              <Card>
                <CardContent className="py-4">
                  <p className="text-sm">
                    월세 <strong>{formatNumber(Math.round(breakEvenRent * 10) / 10)}만원</strong> 이하면 월세가 유리합니다
                    (법정 전환율 {RATES.legalConversionRate}% 기준)
                  </p>
                </CardContent>
              </Card>
            )}

            <SimulationTable data={simData} />
          </>
        )}
      </div>
    </div>
  );
}

/* ─── Sub-components ─── */

function ResultBanner({ result, months }: { result: ComparisonResult; months: number }) {
  const periodLabel = months === 12 ? "1년" : `${months / 12}년`;

  if (result.advantage === "equal") {
    return (
      <div className="rounded-lg bg-muted p-4 text-center" aria-live="polite">
        <p className="text-lg font-bold text-foreground">비용이 동일합니다</p>
      </div>
    );
  }

  const label = result.advantage === "jeonse" ? "전세" : "월세";
  const bgColor = result.advantage === "jeonse" ? "bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800" : "bg-emerald-50 dark:bg-emerald-950 border-emerald-200 dark:border-emerald-800";
  const textColor = result.advantage === "jeonse" ? "text-blue-700 dark:text-blue-300" : "text-emerald-700 dark:text-emerald-300";

  return (
    <div className={`rounded-lg border p-4 text-center ${bgColor}`} aria-live="polite">
      <p className={`text-2xl font-bold ${textColor}`}>
        {label}가 월 {formatNumber(Math.round(result.monthlyDiff))}만원 절약
      </p>
      <p className="text-sm text-muted-foreground mt-1">
        {periodLabel} 총 {formatNumber(Math.round(Math.abs(result.diff)))}만원 차이
      </p>
    </div>
  );
}

function CostBreakdownTable({ result }: { result: ComparisonResult; months: number }) {
  const { jeonse, wolse } = result;
  const rows = [
    { label: "대출이자", jeonse: jeonse.totalLoanInterest, wolse: wolse.depositLoanInterest },
    { label: "보증보험료", jeonse: jeonse.insuranceFee, wolse: 0 },
    { label: "월세 총액", jeonse: 0, wolse: wolse.totalRent },
    { label: "기회비용", jeonse: jeonse.opportunityCost, wolse: wolse.opportunityCost },
    { label: "세액공제 환급", jeonse: 0, wolse: -wolse.taxRefund },
  ];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">비용 구성 비교</CardTitle>
      </CardHeader>
      <CardContent>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b">
              <th className="text-left py-2 font-medium">항목</th>
              <th className="text-right py-2 font-medium text-blue-600 dark:text-blue-400">전세</th>
              <th className="text-right py-2 font-medium text-emerald-600 dark:text-emerald-400">월세</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b last:border-0">
                <td className="py-2 text-muted-foreground">{row.label}</td>
                <td className="py-2 text-right">
                  {row.jeonse !== 0
                    ? `${row.jeonse < 0 ? "-" : ""}${formatNumber(Math.abs(Math.round(row.jeonse * 10) / 10))}만`
                    : "-"}
                </td>
                <td className="py-2 text-right">
                  {row.wolse !== 0
                    ? `${row.wolse < 0 ? "-" : ""}${formatNumber(Math.abs(Math.round(row.wolse * 10) / 10))}만`
                    : "-"}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold border-t-2">
              <td className="py-2">총비용</td>
              <td className="py-2 text-right text-blue-600 dark:text-blue-400">
                {formatNumber(Math.round(jeonse.totalCost))}만
              </td>
              <td className="py-2 text-right text-emerald-600 dark:text-emerald-400">
                {formatNumber(Math.round(wolse.totalCost))}만
              </td>
            </tr>
            <tr className="text-muted-foreground text-xs">
              <td className="pb-2">월평균</td>
              <td className="pb-2 text-right">{formatNumber(Math.round(jeonse.monthlyAvg * 10) / 10)}만</td>
              <td className="pb-2 text-right">{formatNumber(Math.round(wolse.monthlyAvg * 10) / 10)}만</td>
            </tr>
          </tfoot>
        </table>
      </CardContent>
    </Card>
  );
}

function SimulationTable({ data }: { data: ReturnType<typeof generateSimulationData> }) {
  if (data.length === 0) return null;
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">손익분기 시뮬레이션</CardTitle>
        <p className="text-sm text-muted-foreground">
          보증금↔월세 비율에 따른 총비용 변화
        </p>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto max-h-64 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-background">
              <tr className="border-b">
                <th className="text-left py-2 font-medium">월세</th>
                <th className="text-right py-2 font-medium">전세 총비용</th>
                <th className="text-right py-2 font-medium">월세 총비용</th>
                <th className="text-right py-2 font-medium">차이</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => (
                <tr key={row.monthlyRent} className="border-b last:border-0">
                  <td className="py-1.5">{Math.round(row.monthlyRent)}만</td>
                  <td className="py-1.5 text-right">{formatNumber(Math.round(row.jeonseTotalCost))}만</td>
                  <td className="py-1.5 text-right">{formatNumber(Math.round(row.wolseTotalCost))}만</td>
                  <td className={`py-1.5 text-right font-medium ${row.diff >= 0 ? "text-emerald-600" : "text-blue-600"}`}>
                    {row.diff >= 0 ? "월세↓" : "전세↓"} {formatNumber(Math.abs(Math.round(row.diff)))}만
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
