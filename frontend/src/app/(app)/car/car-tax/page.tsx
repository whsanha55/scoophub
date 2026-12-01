"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { calculateCarTax } from "@/domains/calculators/lib/calculators/car/car-tax";
import { VEHICLE_TYPE_LABELS } from "@/domains/calculators/lib/data/car/constants";
import type { VehicleType, Purpose, CarTaxResult } from "@/domains/calculators/lib/data/car/types";
import { formatKRW } from "@/domains/calculators/lib/shared";

const CURRENT_YEAR = 2026;
const years = Array.from({ length: 27 }, (_, i) => 2000 + i);

export default function CarTaxPage() {
  const [vehicleType, setVehicleType] = useState<VehicleType>("passenger");
  const [displacement, setDisplacement] = useState<number | undefined>();
  const [registrationYear, setRegistrationYear] = useState<number>(2026);
  const [purpose, setPurpose] = useState<Purpose>("non_business");

  const showDisplacement = vehicleType !== "ev";

  const result: CarTaxResult | null = useMemo(() => {
    if (showDisplacement && !displacement) return null;
    return calculateCarTax(
      {
        vehicleType,
        displacement: showDisplacement ? displacement! : 0,
        registrationYear,
        purpose,
      },
      CURRENT_YEAR
    );
  }, [vehicleType, displacement, registrationYear, purpose, showDisplacement]);

  // Chart data: tax by vehicle age
  const chartData = useMemo(() => {
    if (showDisplacement && !displacement) return [];
    return Array.from({ length: 20 }, (_, i) => {
      const age = i + 1;
      const regYear = CURRENT_YEAR - age;
      const r = calculateCarTax(
        { vehicleType, displacement: showDisplacement ? displacement! : 0, registrationYear: regYear, purpose },
        CURRENT_YEAR
      );
      return { age: `${age}년`, tax: r.totalAnnual };
    });
  }, [vehicleType, displacement, purpose, showDisplacement]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-2">자동차세 계산기</h1>
      <p className="text-muted-foreground mb-6">
        자동차세, 지방교육세, 연납 할인을 한번에 계산하세요. 차령별 경감률 자동 적용.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Input */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">차량 정보 입력</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>차량 유형</Label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.entries(VEHICLE_TYPE_LABELS) as [VehicleType, string][]).map(
                  ([value, label]) => (
                    <button
                      key={value}
                      onClick={() => setVehicleType(value)}
                      className={`rounded-md border px-3 py-2 text-sm transition-colors ${
                        vehicleType === value
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input hover:bg-accent"
                      }`}
                    >
                      {label}
                    </button>
                  )
                )}
              </div>
            </div>

            {showDisplacement && (
              <div className="space-y-2">
                <Label htmlFor="displacement">배기량 (cc)</Label>
                <Input
                  id="displacement"
                  type="number"
                  value={displacement ?? ""}
                  onChange={(e) => setDisplacement(e.target.value ? Number(e.target.value) : undefined)}
                  placeholder="예: 2,000"
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="regYear">최초 등록연도</Label>
              <select
                id="regYear"
                value={registrationYear}
                onChange={(e) => setRegistrationYear(Number(e.target.value))}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
              >
                {years.map((y) => (
                  <option key={y} value={y}>{y}년</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>용도</Label>
              <RadioGroup
                value={purpose}
                onValueChange={(v) => setPurpose(v as Purpose)}
                className="flex gap-4"
              >
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="non_business" id="nb" />
                  <Label htmlFor="nb" className="font-normal">비영업</Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="business" id="biz" />
                  <Label htmlFor="biz" className="font-normal">영업</Label>
                </div>
              </RadioGroup>
            </div>
          </CardContent>
        </Card>

        {/* Result */}
        {result ? (
          <div className="space-y-4">
            <Card>
              <CardContent className="pt-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">연간 자동차세</p>
                    <p className="text-2xl font-bold">{formatKRW(result.totalAnnual)}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">1월 연납 시</p>
                    <p className="text-2xl font-bold">
                      {formatKRW(result.prepayments.find((p) => p.month === 1)!.payAmount)}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">상세 분해</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">기본세</span><span>{formatKRW(result.baseTax)}</span></div>
                  <div className="flex justify-between text-green-600 dark:text-green-400"><span>차령 경감 ({(result.ageDiscountRate * 100).toFixed(0)}%)</span><span>-{formatKRW(result.ageDiscountAmount)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">경감 후</span><span>{formatKRW(result.adjustedTax)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">지방교육세 (30%)</span><span>{formatKRW(result.educationTax)}</span></div>
                  <hr />
                  <div className="flex justify-between font-semibold"><span>연세액 합계</span><span>{formatKRW(result.totalAnnual)}</span></div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">연납 할인 (2025~2026년 기준)</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>납부 시기</TableHead>
                      <TableHead className="text-right">할인액</TableHead>
                      <TableHead className="text-right">실납부액</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.prepayments.map((p) => (
                      <TableRow key={p.month}>
                        <TableCell>{p.month}월 연납</TableCell>
                        <TableCell className="text-right text-green-600 dark:text-green-400">-{formatKRW(p.discountAmount)}</TableCell>
                        <TableCell className="text-right font-medium">{formatKRW(p.payAmount)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {chartData.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">차령별 세금 추이</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {chartData.filter((_, i) => i % 3 === 0).map((d) => (
                      <div key={d.age} className="flex justify-between text-sm">
                        <span className="text-muted-foreground">{d.age}</span>
                        <span>{formatKRW(d.tax)}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        ) : (
          <Card>
            <CardContent className="flex items-center justify-center h-48 text-muted-foreground">
              차량 정보를 입력하면 결과가 표시됩니다.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
