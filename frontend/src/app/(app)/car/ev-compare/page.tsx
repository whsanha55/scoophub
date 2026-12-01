"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { calculateEvCompare } from "@/domains/calculators/lib/calculators/car/ev-compare";
import { FUEL_TYPE_LABELS } from "@/domains/calculators/lib/data/car/constants";
import type { FuelType, EvCompareResult } from "@/domains/calculators/lib/data/car/types";
import { formatKRW } from "@/domains/calculators/lib/shared";

export default function EvComparePage() {
  const [iceFuelType, setIceFuelType] = useState<FuelType>("gasoline");
  const [iceEfficiency, setIceEfficiency] = useState<number>(12);
  const [iceDisplacement, setIceDisplacement] = useState<number>(2000);
  const [icePrice, setIcePrice] = useState<number | undefined>();
  const [evEfficiency, setEvEfficiency] = useState<number>(5.0);
  const [evPrice, setEvPrice] = useState<number | undefined>();
  const [monthlyDistance, setMonthlyDistance] = useState<number>(1500);
  const [fuelPrice, setFuelPrice] = useState<number | undefined>();
  const [electricityPrice, setElectricityPrice] = useState<number | undefined>();
  const [years, setYears] = useState<number>(5);

  const result: EvCompareResult | null = useMemo(() => {
    if (!icePrice || !evPrice || !fuelPrice || !electricityPrice) return null;
    return calculateEvCompare({
      ice: { fuelType: iceFuelType, efficiency: iceEfficiency, displacement: iceDisplacement, price: icePrice },
      ev: { efficiency: evEfficiency, price: evPrice },
      monthlyDistance,
      fuelPrice,
      electricityPrice,
      years,
    });
  }, [iceFuelType, iceEfficiency, iceDisplacement, icePrice, evEfficiency, evPrice, monthlyDistance, fuelPrice, electricityPrice, years]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-2">전기차 vs 내연차 비교</h1>
      <p className="text-muted-foreground mb-6">
        전기차와 내연차의 연간 유지비를 비교하고 손익분기점을 확인하세요.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Input */}
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-lg">내연차 정보</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>연료 유형</Label>
                <div className="grid grid-cols-3 gap-2">
                  {(["gasoline", "diesel", "lpg"] as FuelType[]).map((ft) => (
                    <button
                      key={ft}
                      onClick={() => setIceFuelType(ft)}
                      className={`rounded-md border px-3 py-2 text-sm transition-colors ${
                        iceFuelType === ft
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input hover:bg-accent"
                      }`}
                    >
                      {FUEL_TYPE_LABELS[ft]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>연비 (km/L)</Label>
                  <Input type="number" value={iceEfficiency} onChange={(e) => setIceEfficiency(Number(e.target.value))} />
                </div>
                <div className="space-y-2">
                  <Label>배기량 (cc)</Label>
                  <Input type="number" value={iceDisplacement} onChange={(e) => setIceDisplacement(Number(e.target.value))} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>차량 가격 (만원)</Label>
                  <Input type="number" value={icePrice ?? ""} onChange={(e) => setIcePrice(e.target.value ? Number(e.target.value) : undefined)} placeholder="예: 2,500" />
                </div>
                <div className="space-y-2">
                  <Label>유가 (원/L)</Label>
                  <Input type="number" value={fuelPrice ?? ""} onChange={(e) => setFuelPrice(e.target.value ? Number(e.target.value) : undefined)} placeholder="예: 1,740" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-lg">전기차 정보</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>전비 (km/kWh)</Label>
                  <Input type="number" value={evEfficiency} onChange={(e) => setEvEfficiency(Number(e.target.value))} step={0.1} />
                </div>
                <div className="space-y-2">
                  <Label>차량 가격 (만원)</Label>
                  <Input type="number" value={evPrice ?? ""} onChange={(e) => setEvPrice(e.target.value ? Number(e.target.value) : undefined)} placeholder="예: 4,700" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>전기 요금 (원/kWh)</Label>
                <Input type="number" value={electricityPrice ?? ""} onChange={(e) => setElectricityPrice(e.target.value ? Number(e.target.value) : undefined)} placeholder="예: 347" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-lg">운행 조건</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>월 주행거리 (km)</Label>
                  <Input type="number" value={monthlyDistance} onChange={(e) => setMonthlyDistance(Number(e.target.value))} />
                </div>
                <div className="space-y-2">
                  <Label>비교 기간</Label>
                  <select value={years} onChange={(e) => setYears(Number(e.target.value))} className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm">
                    {[3, 5, 7, 10].map((y) => (<option key={y} value={y}>{y}년</option>))}
                  </select>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Result */}
        {result ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <Card>
                <CardContent className="pt-6 text-center">
                  <p className="text-xs text-muted-foreground">내연차 연간</p>
                  <p className="text-lg font-bold">{formatKRW(result.iceAnnualMaintenance)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-6 text-center">
                  <p className="text-xs text-muted-foreground">전기차 연간</p>
                  <p className="text-lg font-bold">{formatKRW(result.evAnnualMaintenance)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-6 text-center">
                  <p className="text-xs text-muted-foreground">연간 절약액</p>
                  <p className={`text-lg font-bold ${result.annualSaving > 0 ? "text-green-600" : "text-red-600"}`}>
                    {result.annualSaving > 0 ? "+" : ""}{formatKRW(result.annualSaving)}
                  </p>
                </CardContent>
              </Card>
            </div>

            {result.breakEvenYear !== null && result.breakEvenYear > 0 && (
              <div className="rounded-md bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 p-4 text-sm">
                전기차 전환 시 <strong>연 {formatKRW(result.annualSaving)}</strong> 절약,{" "}
                <strong>{result.breakEvenYear}년차</strong>에 본전
              </div>
            )}

            <Card>
              <CardHeader>
                <CardTitle className="text-base">연도별 누적비용 비교</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>연도</TableHead>
                      <TableHead className="text-right">내연차 누적</TableHead>
                      <TableHead className="text-right">전기차 누적</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.yearlyComparison.map((row) => (
                      <TableRow key={row.year}>
                        <TableCell>{row.year}년차</TableCell>
                        <TableCell className="text-right">{formatKRW(row.iceCumulative)}</TableCell>
                        <TableCell className="text-right">{formatKRW(row.evCumulative)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card>
            <CardContent className="flex items-center justify-center h-48 text-muted-foreground">
              내연차와 전기차 정보를 모두 입력하면 결과가 표시됩니다.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
