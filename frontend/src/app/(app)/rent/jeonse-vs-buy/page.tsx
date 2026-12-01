"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import NumberInput from "@/domains/calculators/components/NumberInput";
import { calculateJeonseVsBuy } from "@/domains/calculators/lib/calculators/rent/jeonse-vs-buy";
import { formatManwon } from "@/domains/calculators/lib/rent-utils";

export default function JeonseVsBuyPage() {
  const [comparisonYears, setComparisonYears] = useState<3 | 5 | 10>(5);
  const [jeonseDeposit, setJeonseDeposit] = useState<number | undefined>();
  const [jeonseOwnCapital, setJeonseOwnCapital] = useState<number | undefined>();
  const [jeonseLoanRate, setJeonseLoanRate] = useState<number | undefined>(4.0);
  const [jeonseRenewalRate, setJeonseRenewalRate] = useState<number | undefined>(5);
  const [purchasePrice, setPurchasePrice] = useState<number | undefined>();
  const [buyOwnCapital, setBuyOwnCapital] = useState<number | undefined>();
  const [mortgageRate, setMortgageRate] = useState<number | undefined>(4.5);
  const [repaymentType, setRepaymentType] = useState<
    "equalPrincipalInterest" | "equalPrincipal" | "bullet"
  >("equalPrincipalInterest");
  const [expectedAppreciation, setExpectedAppreciation] = useState<number | undefined>(3);
  const [acquisitionTaxRate, setAcquisitionTaxRate] = useState<number | undefined>(1.1);

  const result = useMemo(() => {
    if (!jeonseDeposit || jeonseDeposit <= 0) return null;
    if (jeonseOwnCapital == null) return null;
    if (!purchasePrice || purchasePrice <= 0) return null;
    if (buyOwnCapital == null) return null;
    if (!jeonseLoanRate || !mortgageRate) return null;
    return calculateJeonseVsBuy({
      comparisonYears,
      jeonseDeposit,
      jeonseOwnCapital,
      jeonseLoanRate,
      jeonseRenewalRate: jeonseRenewalRate ?? 5,
      purchasePrice,
      buyOwnCapital,
      mortgageRate,
      repaymentType,
      expectedAppreciation: expectedAppreciation ?? 0,
      acquisitionTaxRate: acquisitionTaxRate ?? 1.1,
    });
  }, [comparisonYears, jeonseDeposit, jeonseOwnCapital, jeonseLoanRate, jeonseRenewalRate, purchasePrice, buyOwnCapital, mortgageRate, repaymentType, expectedAppreciation, acquisitionTaxRate]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">전세 vs 매매 비교</h1>
        <p className="text-muted-foreground">전세 유지 vs 주택 매매의 장기 비용 비교</p>
      </div>

      <div className="space-y-6">
        {/* Advantage Banner */}
        {result && (() => {
          if (result.advantage === "equal") {
            return (
              <div className="rounded-lg bg-muted p-4 text-center">
                <p className="text-lg font-bold">비용이 거의 동일합니다</p>
              </div>
            );
          }
          const label = result.advantage === "jeonse" ? "전세 유지" : "매매";
          const bg = result.advantage === "jeonse" ? "bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800" : "bg-emerald-50 dark:bg-emerald-950 border-emerald-200 dark:border-emerald-800";
          const tc = result.advantage === "jeonse" ? "text-blue-700 dark:text-blue-300" : "text-emerald-700 dark:text-emerald-300";
          return (
            <div className={`rounded-lg border p-4 text-center ${bg}`}>
              <p className={`text-2xl font-bold ${tc}`}>
                {label}가 {formatManwon(Math.abs(result.diff))} 유리
              </p>
              <p className="text-sm text-muted-foreground mt-1">{comparisonYears}년 기준 총비용 차이</p>
            </div>
          );
        })()}

        {/* Period Selector */}
        <Card>
          <CardContent className="pt-4">
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">비교 기간</Label>
              <Select value={String(comparisonYears)} onValueChange={(v) => setComparisonYears(Number(v) as 3 | 5 | 10)}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => `${v}년`}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value="3">3년</SelectItem>
                  <SelectItem value="5">5년</SelectItem>
                  <SelectItem value="10">10년</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">전세 조건</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <NumberInput label="전세보증금" value={jeonseDeposit} onChange={setJeonseDeposit} />
              <NumberInput label="자기자본" value={jeonseOwnCapital} onChange={setJeonseOwnCapital}
                helpText={jeonseDeposit && jeonseOwnCapital != null ? `대출: ${formatManwon(Math.max(0, jeonseDeposit - jeonseOwnCapital))}` : undefined} />
              <NumberInput label="전세대출 금리" value={jeonseLoanRate} onChange={setJeonseLoanRate} suffix="%" />
              <NumberInput label="갱신 인상률 (2년마다)" value={jeonseRenewalRate} onChange={setJeonseRenewalRate} suffix="%"
                helpText="법정 상한 5%" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">매매 조건</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <NumberInput label="매매가" value={purchasePrice} onChange={setPurchasePrice} />
              <NumberInput label="자기자본" value={buyOwnCapital} onChange={setBuyOwnCapital}
                helpText={purchasePrice && buyOwnCapital != null ? `대출: ${formatManwon(Math.max(0, purchasePrice - buyOwnCapital))}` : undefined} />
              <NumberInput label="주담대 금리" value={mortgageRate} onChange={setMortgageRate} suffix="%" />
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">상환 방식</Label>
                <Select value={repaymentType} onValueChange={(v) => setRepaymentType(v as typeof repaymentType)}>
                  <SelectTrigger><SelectValue>{(v) => ({ equalPrincipalInterest: "원리금균등", equalPrincipal: "원금균등", bullet: "만기일시" } as Record<string, string>)[v]}</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="equalPrincipalInterest">원리금균등</SelectItem>
                    <SelectItem value="equalPrincipal">원금균등</SelectItem>
                    <SelectItem value="bullet">만기일시</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <NumberInput label="예상 연 상승률" value={expectedAppreciation} onChange={setExpectedAppreciation} suffix="%" />
              <NumberInput label="취득세율" value={acquisitionTaxRate} onChange={setAcquisitionTaxRate} suffix="%"
                helpText="1주택 6억 이하 1.1%, 9억 이하 2.2%" />
            </CardContent>
          </Card>
        </div>

        {result && (
          <>
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">비용 비교 ({comparisonYears}년)</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-lg bg-blue-50 dark:bg-blue-950 p-4 text-center">
                    <p className="text-sm text-muted-foreground mb-1">전세 총비용</p>
                    <p className="text-xl font-bold text-blue-700 dark:text-blue-300">{formatManwon(result.jeonseTotalCost)}</p>
                  </div>
                  <div className="rounded-lg bg-emerald-50 p-4 text-center">
                    <p className="text-sm text-muted-foreground mb-1">매매 순비용</p>
                    <p className="text-xl font-bold text-emerald-700">{formatManwon(result.buyTotalCost - result.buyAssetAppreciation)}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      비용 {formatManwon(result.buyTotalCost)} - 시세차익 {formatManwon(result.buyAssetAppreciation)}
                    </p>
                  </div>
                </div>
                <div className="border-t pt-3 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">손익분기 상승률</span>
                    <span className="font-medium">연 {result.breakEvenAppreciation}%</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    매매가가 연 {result.breakEvenAppreciation}% 이상 오르면 매매가 유리합니다.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Yearly Breakdown Table */}
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">연도별 누적 비용</CardTitle></CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-2 font-medium">연도</th>
                        <th className="text-right py-2 font-medium text-blue-600">전세</th>
                        <th className="text-right py-2 font-medium text-emerald-600">매매</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.yearlyBreakdown.map((row) => (
                        <tr key={row.year} className="border-b last:border-0">
                          <td className="py-2">{row.year}년</td>
                          <td className="py-2 text-right">{formatManwon(row.jeonseCumulativeCost)}</td>
                          <td className="py-2 text-right">{formatManwon(row.buyCumulativeCost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
