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
import { calculateGuaranteeInsurance } from "@/domains/calculators/lib/calculators/rent/guarantee-insurance";
import { formatNumber } from "@/domains/calculators/lib/rent-utils";

export default function GuaranteeInsurancePage() {
  const [guaranteeAmount, setGuaranteeAmount] = useState<number | undefined>();
  const [guaranteePeriodYears, setGuaranteePeriodYears] = useState<1 | 2>(2);

  const results = useMemo(() => {
    if (!guaranteeAmount || guaranteeAmount <= 0) return null;
    return calculateGuaranteeInsurance({ guaranteeAmount, guaranteePeriodYears });
  }, [guaranteeAmount, guaranteePeriodYears]);

  const minFee = results ? Math.min(...results.map((r) => r.totalFee)) : null;

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">전세보증보험 비용 계산기</h1>
        <p className="text-muted-foreground">HUG/SGI/HF 3사 보증보험료 동시 비교</p>
      </div>

      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">보증 조건</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <NumberInput label="보증금액 (전세보증금)" value={guaranteeAmount} onChange={setGuaranteeAmount} />
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">보증기간</Label>
                <Select value={String(guaranteePeriodYears)} onValueChange={(v) => setGuaranteePeriodYears(Number(v) as 1 | 2)}>
                  <SelectTrigger><SelectValue>{(v) => `${v}년`}</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1년</SelectItem>
                    <SelectItem value="2">2년</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {results && minFee !== null && (
            <div className="space-y-4">
              {(() => {
                const cheapest = results.find((r) => r.totalFee === minFee)!;
                return (
                  <div className="rounded-lg border bg-emerald-50 border-emerald-200 p-4 text-center">
                    <p className="text-sm text-muted-foreground mb-1">최저 보증료</p>
                    <p className="text-2xl font-bold text-emerald-700">{cheapest.insurer.label}</p>
                    <p className="text-sm text-emerald-600 mt-1">
                      {guaranteePeriodYears}년 총 {formatNumber(Math.round(cheapest.totalFee))}만원
                    </p>
                  </div>
                );
              })()}

              <Card>
                <CardHeader className="pb-3"><CardTitle className="text-base">3사 비교</CardTitle></CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b">
                          <th className="text-left py-2 font-medium">보증기관</th>
                          <th className="text-right py-2 font-medium">요율</th>
                          <th className="text-right py-2 font-medium">연 보증료</th>
                          <th className="text-right py-2 font-medium">총 보증료</th>
                          <th className="text-right py-2 font-medium">월 환산</th>
                        </tr>
                      </thead>
                      <tbody>
                        {results.map((r) => {
                          const isCheapest = r.totalFee === minFee;
                          return (
                            <tr key={r.insurer.id} className={`border-b last:border-b-0 ${isCheapest ? "bg-emerald-50" : ""}`}>
                              <td className="py-3">
                                <div className="flex items-center gap-2">
                                  <span className={isCheapest ? "font-semibold text-emerald-700" : ""}>{r.insurer.label}</span>
                                  {isCheapest && <span className="text-xs bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded">최저가</span>}
                                </div>
                                <p className="text-xs text-muted-foreground mt-0.5">{r.insurer.features}</p>
                              </td>
                              <td className="text-right py-3">{r.insurer.defaultRate}%</td>
                              <td className="text-right py-3">{formatNumber(Math.round(r.annualFee))}만원</td>
                              <td className={`text-right py-3 font-medium ${isCheapest ? "text-emerald-700" : ""}`}>
                                {formatNumber(Math.round(r.totalFee))}만원
                              </td>
                              <td className="text-right py-3 text-muted-foreground">
                                {formatNumber(Math.round(r.monthlyEquivalent * 10) / 10)}만원
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3"><CardTitle className="text-base">요율 범위 참고</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {results.map((r) => (
                    <div key={r.insurer.id} className="flex justify-between">
                      <span className="text-muted-foreground">{r.insurer.label}</span>
                      <span>{r.insurer.rateRange[0]}% ~ {r.insurer.rateRange[1]}%</span>
                    </div>
                  ))}
                  <p className="text-xs text-muted-foreground pt-2 border-t">
                    실제 요율은 신용등급, 주택 유형 등에 따라 달라집니다. 위 계산은 기본 요율 기준입니다.
                  </p>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
