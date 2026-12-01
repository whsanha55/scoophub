"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { calculateMaintenanceCost } from "@/domains/calculators/lib/calculators/car/maintenance-cost";
import {
  VEHICLE_TYPE_LABELS,
  FUEL_TYPE_LABELS,
  DRIVER_AGE_LABELS,
  DEFAULT_FUEL_EFFICIENCY,
  DEFAULT_INSURANCE,
  getDefaultRepair,
} from "@/domains/calculators/lib/data/car/constants";
import type {
  VehicleType,
  FuelType,
  DriverAge,
  Purpose,
  MaintenanceCostResult,
} from "@/domains/calculators/lib/data/car/types";
import { formatKRW } from "@/domains/calculators/lib/shared";

export default function MaintenancePage() {
  const [vehicleType, setVehicleType] = useState<VehicleType>("passenger");
  const [fuelType, setFuelType] = useState<FuelType>("gasoline");
  const [fuelEfficiency, setFuelEfficiency] = useState<number>(12);
  const [monthlyDistance, setMonthlyDistance] = useState<number>(1000);
  const [fuelPrice, setFuelPrice] = useState<number | undefined>();
  const [displacement, setDisplacement] = useState<number | undefined>();
  const [vehicleAge, setVehicleAge] = useState<number>(1);
  const [purpose, setPurpose] = useState<Purpose>("non_business");
  const [driverAge, setDriverAge] = useState<DriverAge>("30s");
  const [annualInsurance, setAnnualInsurance] = useState<number>(60);
  const [monthlyParking, setMonthlyParking] = useState<number>(0);
  const [annualRepair, setAnnualRepair] = useState<number>(20);

  const isEv = vehicleType === "ev";
  const showDisplacement = !isEv;

  const result: MaintenanceCostResult | null = useMemo(() => {
    if (!fuelPrice || !fuelEfficiency || !monthlyDistance) return null;
    if (showDisplacement && !displacement) return null;
    return calculateMaintenanceCost({
      vehicleType,
      fuelType: isEv ? "electric" : fuelType,
      fuelEfficiency,
      monthlyDistance,
      fuelPrice,
      displacement: showDisplacement ? displacement! : 0,
      vehicleAge,
      purpose,
      annualInsurance,
      driverAge,
      monthlyParking,
      annualRepair,
    });
  }, [vehicleType, fuelType, fuelEfficiency, monthlyDistance, fuelPrice, displacement, vehicleAge, purpose, annualInsurance, driverAge, monthlyParking, annualRepair, showDisplacement, isEv]);

  const pieData = useMemo(() => {
    if (!result) return [];
    return [
      { name: "연료비", value: result.fuel.monthly },
      { name: "자동차세", value: result.carTax.monthly },
      { name: "보험료", value: result.insurance.monthly },
      { name: "정비비", value: result.repair.monthly },
      { name: "주차비", value: result.parking.monthly },
    ].filter((d) => d.value > 0);
  }, [result]);

  const PIE_COLORS = ["#3B82F6", "#8B5CF6", "#22C55E", "#F97316", "#EF4444"];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-2">자동차 유지비 계산기</h1>
      <p className="text-muted-foreground mb-6">
        자동차 월/연간 유지비를 종합적으로 계산하세요. 연료비, 자동차세, 보험료, 정비비, 주차비 항목별 분석.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Input */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">차량 & 운행 정보</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>차량 유형</Label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.entries(VEHICLE_TYPE_LABELS) as [VehicleType, string][]).map(([value, label]) => (
                  <button
                    key={value}
                    onClick={() => {
                      setVehicleType(value);
                      if (value === "ev") {
                        setFuelType("electric");
                        setFuelEfficiency(DEFAULT_FUEL_EFFICIENCY.electric);
                      }
                    }}
                    className={`rounded-md border px-3 py-2 text-sm transition-colors ${
                      vehicleType === value
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-input hover:bg-accent"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {!isEv && (
              <div className="space-y-1.5">
                <Label>연료 유형</Label>
                <div className="grid grid-cols-3 gap-2">
                  {(["gasoline", "diesel", "lpg"] as FuelType[]).map((ft) => (
                    <button
                      key={ft}
                      onClick={() => {
                        setFuelType(ft);
                        setFuelEfficiency(DEFAULT_FUEL_EFFICIENCY[ft]);
                      }}
                      className={`rounded-md border px-3 py-2 text-sm transition-colors ${
                        fuelType === ft
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input hover:bg-accent"
                      }`}
                    >
                      {FUEL_TYPE_LABELS[ft]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{isEv ? "전비 (km/kWh)" : "연비 (km/L)"}</Label>
                <Input type="number" value={fuelEfficiency} onChange={(e) => setFuelEfficiency(Number(e.target.value))} />
              </div>
              <div className="space-y-2">
                <Label>월 주행거리 (km)</Label>
                <Input type="number" value={monthlyDistance} onChange={(e) => setMonthlyDistance(Number(e.target.value))} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>{isEv ? "전기 요금 (원/kWh)" : "유가 (원/L)"}</Label>
              <Input
                type="number"
                value={fuelPrice ?? ""}
                onChange={(e) => setFuelPrice(e.target.value ? Number(e.target.value) : undefined)}
                placeholder={isEv ? "예: 347" : "예: 1,740"}
              />
            </div>

            {showDisplacement && (
              <div className="space-y-2">
                <Label>배기량 (cc)</Label>
                <Input
                  type="number"
                  value={displacement ?? ""}
                  onChange={(e) => setDisplacement(e.target.value ? Number(e.target.value) : undefined)}
                  placeholder="예: 2,000"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>차령</Label>
                <select
                  value={vehicleAge}
                  onChange={(e) => {
                    const age = Number(e.target.value);
                    setVehicleAge(age);
                    setAnnualRepair(getDefaultRepair(age, isEv));
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
                >
                  {Array.from({ length: 20 }, (_, i) => i + 1).map((a) => (
                    <option key={a} value={a}>{a}년</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>운전자 연령</Label>
                <select
                  value={driverAge}
                  onChange={(e) => {
                    const age = e.target.value as DriverAge;
                    setDriverAge(age);
                    setAnnualInsurance(DEFAULT_INSURANCE[age]);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
                >
                  {(Object.entries(DRIVER_AGE_LABELS) as [DriverAge, string][]).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>용도</Label>
              <RadioGroup value={purpose} onValueChange={(v) => setPurpose(v as Purpose)} className="flex gap-4">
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

            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>연간 보험료 (만원)</Label>
                <Input type="number" value={annualInsurance} onChange={(e) => setAnnualInsurance(Number(e.target.value))} />
              </div>
              <div className="space-y-2">
                <Label>월 주차비 (만원)</Label>
                <Input type="number" value={monthlyParking} onChange={(e) => setMonthlyParking(Number(e.target.value))} />
              </div>
              <div className="space-y-2">
                <Label>연간 정비비 (만원)</Label>
                <Input type="number" value={annualRepair} onChange={(e) => setAnnualRepair(Number(e.target.value))} />
              </div>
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
                    <p className="text-sm text-muted-foreground">월 유지비</p>
                    <p className="text-3xl font-bold">{formatKRW(result.totalMonthly)}</p>
                  </div>
                  <div className="text-center">
                    <p className="text-sm text-muted-foreground">연간 유지비</p>
                    <p className="text-3xl font-bold">{formatKRW(result.totalAnnual)}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">항목별 분해</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {[
                    { label: "연료비", monthly: result.fuel.monthly },
                    { label: "자동차세", monthly: result.carTax.monthly },
                    { label: "보험료", monthly: result.insurance.monthly },
                    { label: "정비비", monthly: result.repair.monthly },
                    { label: "주차비", monthly: result.parking.monthly },
                  ].map((r) => (
                    <div key={r.label}>
                      <div className="flex justify-between text-sm mb-1">
                        <span>{r.label}</span>
                        <span>월 {formatKRW(r.monthly)} · 연 {formatKRW(r.monthly * 12)}</span>
                      </div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${(r.monthly / result.totalMonthly) * 100}%` }}
                        />
                      </div>
                      <p className="text-xs text-muted-foreground text-right mt-0.5">
                        {((r.monthly / result.totalMonthly) * 100).toFixed(1)}%
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Simple bar chart */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">비중</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex h-8 rounded-full overflow-hidden">
                  {pieData.map((d, i) => (
                    <div
                      key={d.name}
                      className="h-full flex items-center justify-center text-xs text-white font-medium"
                      style={{
                        width: `${(d.value / result.totalMonthly) * 100}%`,
                        backgroundColor: PIE_COLORS[i % PIE_COLORS.length],
                      }}
                    >
                      {(d.value / result.totalMonthly) * 100 > 10 && `${((d.value / result.totalMonthly) * 100).toFixed(0)}%`}
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-3 mt-3">
                  {pieData.map((d, i) => (
                    <span key={d.name} className="flex items-center gap-1 text-xs text-muted-foreground">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: PIE_COLORS[i] }} />
                      {d.name}
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card>
            <CardContent className="flex items-center justify-center h-48 text-muted-foreground">
              차량 정보와 유가를 입력하면 결과가 표시됩니다.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
