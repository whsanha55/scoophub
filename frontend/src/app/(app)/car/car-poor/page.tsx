"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { calculateCarPoor } from "@/domains/calculators/lib/calculators/car/car-poor";
import { RISK_LEVEL_LABELS } from "@/domains/calculators/lib/data/car/constants";
import type { CarPoorResult } from "@/domains/calculators/lib/data/car/types";
import { formatKRW } from "@/domains/calculators/lib/shared";

export default function CarPoorPage() {
  const [monthlyIncome, setMonthlyIncome] = useState<number | undefined>();
  const [vehiclePrice, setVehiclePrice] = useState<number | undefined>();
  const [loanMonths, setLoanMonths] = useState<number>(60);
  const [loanRate, setLoanRate] = useState<number>(5);
  const [monthlyMaintenance, setMonthlyMaintenance] = useState<number>(30);

  const result: CarPoorResult | null = useMemo(() => {
    if (!monthlyIncome || !vehiclePrice) return null;
    return calculateCarPoor({
      monthlyIncome,
      vehiclePrice,
      loanMonths,
      loanRate,
      monthlyMaintenance,
    });
  }, [monthlyIncome, vehiclePrice, loanMonths, loanRate, monthlyMaintenance]);

  const riskInfo = result ? RISK_LEVEL_LABELS[result.riskLevel] : null;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-2">카푸어 자가진단</h1>
      <p className="text-muted-foreground mb-6">
        내 소득 대비 자동차 구매/유지비용이 적정한지 진단하세요.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Input */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">소득 & 차량 정보</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>월 소득 세후 (만원)</Label>
              <Input type="number" value={monthlyIncome ?? ""} onChange={(e) => setMonthlyIncome(e.target.value ? Number(e.target.value) : undefined)} placeholder="예: 280" />
            </div>
            <div className="space-y-2">
              <Label>차량 가격 (만원)</Label>
              <Input type="number" value={vehiclePrice ?? ""} onChange={(e) => setVehiclePrice(e.target.value ? Number(e.target.value) : undefined)} placeholder="예: 2,300" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>할부 기간</Label>
                <select value={loanMonths} onChange={(e) => setLoanMonths(Number(e.target.value))} className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm">
                  {[12, 24, 36, 48, 60, 72, 84].map((m) => (<option key={m} value={m}>{m}개월</option>))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>할부 금리 (연 %)</Label>
                <Input type="number" value={loanRate} onChange={(e) => setLoanRate(Number(e.target.value))} step={0.1} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>월 유지비 예상 (만원)</Label>
              <Input type="number" value={monthlyMaintenance} onChange={(e) => setMonthlyMaintenance(Number(e.target.value))} placeholder="예: 30" />
            </div>
          </CardContent>
        </Card>

        {/* Result */}
        {result && riskInfo ? (
          <div className="space-y-4">
            <Card className={`${riskInfo.bg} border-2`}>
              <CardContent className="p-6 text-center">
                <p className="text-sm text-muted-foreground mb-2">카푸어 진단 결과</p>
                <p className={`text-4xl font-bold ${riskInfo.color}`}>{riskInfo.label}</p>
                <p className="text-lg mt-2">
                  소득 대비 <span className="font-semibold">{result.incomeRatio.toFixed(1)}%</span>
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  {(["safe", "caution", "danger", "car_poor"] as const).map((level) => {
                    const info = RISK_LEVEL_LABELS[level];
                    return (
                      <div
                        key={level}
                        className={`px-3 py-1 rounded text-xs font-medium ${
                          result.riskLevel === level
                            ? `${info.color} ${info.bg} ring-2 ring-current`
                            : "text-muted-foreground bg-muted"
                        }`}
                      >
                        {info.label}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 space-y-3">
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">월 할부금</span>
                  <span className="font-medium">{formatKRW(result.monthlyLoanPayment)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">월 유지비</span>
                  <span className="font-medium">{formatKRW(monthlyMaintenance * 10000)}</span>
                </div>
                <div className="flex justify-between border-t pt-3">
                  <span className="text-sm font-semibold">월 총 차량비용</span>
                  <span className="text-lg font-bold">{formatKRW(result.monthlyCarCost)}</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-sm text-muted-foreground mb-1">소득 대비 20% 이내 적정 차량가</p>
                <p className="text-2xl font-bold">
                  {result.recommendedMaxPrice > 0
                    ? `${result.recommendedMaxPrice.toLocaleString()}만원`
                    : "유지비가 높아 할부가 어렵습니다"}
                </p>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card>
            <CardContent className="flex items-center justify-center h-48 text-muted-foreground">
              소득과 차량 정보를 입력하면 결과가 표시됩니다.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
