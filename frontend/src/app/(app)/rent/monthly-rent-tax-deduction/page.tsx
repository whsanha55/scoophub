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
import { calculateTaxDeduction } from "@/domains/calculators/lib/calculators/rent/tax-deduction";
import { formatNumber } from "@/domains/calculators/lib/rent-utils";
import { CircleCheck, CircleX } from "lucide-react";

export default function TaxDeductionPage() {
  const [income, setIncome] = useState<number | undefined>();
  const [rent, setRent] = useState<number | undefined>();
  const [housingType, setHousingType] = useState<"apartment" | "officetel" | "multi" | "detached">("officetel");
  const [area, setArea] = useState<number | undefined>();
  const [homeless, setHomeless] = useState(true);
  const [householder, setHouseholder] = useState(true);

  const result = useMemo(() => {
    if (income == null || rent == null || rent <= 0 || area == null) return null;
    return calculateTaxDeduction({
      annualIncome: income,
      monthlyRent: rent,
      housingType,
      exclusiveArea: area,
      isHomeless: homeless,
      isHouseholder: householder,
    });
  }, [income, rent, housingType, area, homeless, householder]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">월세 세액공제 계산기</h1>
        <p className="text-muted-foreground">공제 자격 자동 판정, 예상 환급액 즉시 확인</p>
      </div>

      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">입력 조건</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <NumberInput label="총급여(연)" value={income} onChange={setIncome} />
              <NumberInput label="월세" value={rent} onChange={setRent} />
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">주택 유형</Label>
                <Select value={housingType} onValueChange={(v) => setHousingType(v as typeof housingType)}>
                  <SelectTrigger><SelectValue>{(v) => ({ apartment: "아파트", officetel: "오피스텔", multi: "다세대", detached: "단독주택" } as Record<string, string>)[v]}</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="apartment">아파트</SelectItem>
                    <SelectItem value="officetel">오피스텔</SelectItem>
                    <SelectItem value="multi">다세대</SelectItem>
                    <SelectItem value="detached">단독주택</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <NumberInput label="전용면적" value={area} onChange={setArea} suffix="㎡" />
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium">무주택자</Label>
                <Switch checked={homeless} onCheckedChange={setHomeless} />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium">세대주</Label>
                <Switch checked={householder} onCheckedChange={setHouseholder} />
              </div>
            </CardContent>
          </Card>

          {result && (
            <div className="space-y-4">
              <div className={`rounded-lg border p-4 text-center ${result.eligible ? "bg-emerald-50 border-emerald-200" : "bg-red-50 dark:bg-red-950 border-red-200"}`}>
                <p className={`text-xl font-bold ${result.eligible ? "text-emerald-700" : "text-red-700"}`}>
                  {result.eligible ? "✅ 공제 대상" : "❌ 공제 불가"}
                </p>
              </div>

              <Card>
                <CardHeader className="pb-3"><CardTitle className="text-base">요건 체크리스트</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {result.checks.map((check) => (
                    <div key={check.label} className="flex items-start gap-2">
                      {check.passed ? <CircleCheck className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" /> : <CircleX className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />}
                      <div>
                        <p className="text-sm font-medium">{check.label}</p>
                        <p className="text-xs text-muted-foreground">{check.detail}</p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {result.eligible && (
                <Card>
                  <CardHeader className="pb-3"><CardTitle className="text-base">환급 계산</CardTitle></CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    <div className="flex justify-between"><span className="text-muted-foreground">공제율</span><span>{(result.deductionRate * 100)}%</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">공제 대상액 (연)</span><span>{formatNumber(result.annualDeductionBase)}만원</span></div>
                    <div className="flex justify-between text-lg font-semibold pt-2 border-t">
                      <span>예상 환급액 (연)</span>
                      <span className="text-emerald-600">{formatNumber(Math.round(result.annualRefund * 10) / 10)}만원</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>월 환산 절약액</span>
                      <span>{formatNumber(Math.round(result.monthlyEquivalent * 10) / 10)}만원</span>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
