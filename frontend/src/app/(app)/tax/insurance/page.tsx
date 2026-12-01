"use client";

import { decodeShareParams } from "@/domains/calculators/lib/shared";

import { useState, useMemo, useEffect } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import { INSURANCE_RATES_2026 } from "@/domains/calculators/lib/data/tax/insurance-rates";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

interface InsuranceResult {
  pension: { employee: number; employer: number };
  health: { employee: number; employer: number };
  ltc: { employee: number; employer: number };
  employment: { employee: number; employer: number };
  totalEmployee: number;
  totalEmployer: number;
}

function calcInsurance(monthlySalary: number, type: "employee" | "regional"): InsuranceResult {
  const ins = INSURANCE_RATES_2026;
  const pensionBase = clamp(monthlySalary, ins.nationalPension.lowerLimit, ins.nationalPension.upperLimit);

  if (type === "employee") {
    const pensionE = Math.round(pensionBase * ins.nationalPension.employee);
    const pensionR = Math.round(pensionBase * ins.nationalPension.employer);
    const healthE = Math.round(monthlySalary * ins.healthInsurance.employee);
    const healthR = Math.round(monthlySalary * ins.healthInsurance.employer);
    const ltcE = Math.round(healthE * ins.longTermCare.rateOfHealth);
    const ltcR = Math.round(healthR * ins.longTermCare.rateOfHealth);
    const empE = Math.round(monthlySalary * ins.employmentInsurance.employee);
    const empR = Math.round(monthlySalary * ins.employmentInsurance.employer);
    return {
      pension: { employee: pensionE, employer: pensionR },
      health: { employee: healthE, employer: healthR },
      ltc: { employee: ltcE, employer: ltcR },
      employment: { employee: empE, employer: empR },
      totalEmployee: pensionE + healthE + ltcE + empE,
      totalEmployer: pensionR + healthR + ltcR + empR,
    };
  } else {
    // Regional: full burden on individual, no employment insurance
    const pension = Math.round(pensionBase * ins.nationalPension.total);
    const health = Math.round(monthlySalary * ins.healthInsurance.total);
    const ltc = Math.round(health * ins.longTermCare.rateOfHealth);
    return {
      pension: { employee: pension, employer: 0 },
      health: { employee: health, employer: 0 },
      ltc: { employee: ltc, employer: 0 },
      employment: { employee: 0, employer: 0 },
      totalEmployee: pension + health + ltc,
      totalEmployer: 0,
    };
  }
}

export default function SocialInsurancePage() {
  const [type, setType] = useState<"employee" | "regional">("employee");
  const [salary, setSalary] = useState<number | undefined>();

  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    // 공유 링크 파라미터는 마운트 시 한 번만 URL에서 state로 복원하는 의도적 패턴이라 effect 내 setState를 허용한다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (p.type) setType(p.type as "employee" | "regional");
    if (p.salary) setSalary(Number(p.salary));
  }, []);

  const result = useMemo(() => {
    if (!salary) return null;
    return calcInsurance(salary * 10_000, type);
  }, [salary, type]);

  const items = result ? [
    { label: "국민연금", e: result.pension.employee, r: result.pension.employer },
    { label: "건강보험", e: result.health.employee, r: result.health.employer },
    { label: "장기요양보험", e: result.ltc.employee, r: result.ltc.employer },
    { label: "고용보험", e: result.employment.employee, r: result.employment.employer },
  ] : [];

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">4대보험 계산기</h1>
        <p className="text-muted-foreground">직장가입자·지역가입자 4대보험료를 계산합니다 (2026년 요율 기준)</p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-1/2 space-y-4">
          <Tabs value={type} onValueChange={(v) => setType(v as "employee" | "regional")}>
            <TabsList className="w-full">
              <TabsTrigger value="employee" className="flex-1">직장가입자</TabsTrigger>
              <TabsTrigger value="regional" className="flex-1">지역가입자</TabsTrigger>
            </TabsList>
          </Tabs>
          <NumberInput
            label={type === "employee" ? "월 급여 (세전)" : "월 소득"}
            value={salary} onChange={setSalary} suffix="만원"
          />
        </div>

        <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
          {result ? (
            <>
              <Card className="border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/50">
                <CardContent className="py-6">
                  <p className="text-sm text-muted-foreground mb-1">본인 부담 합계 (월)</p>
                  <p className="text-3xl font-bold">{result.totalEmployee.toLocaleString("ko-KR")}원</p>
                  {type === "employee" && (
                    <p className="text-sm text-muted-foreground mt-1">
                      사업주 부담: {result.totalEmployer.toLocaleString()}원
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="py-4">
                  <div className="space-y-0.5">
                    <div className="grid grid-cols-3 text-xs font-medium text-muted-foreground pb-2 border-b">
                      <span>항목</span>
                      <span className="text-right">본인</span>
                      {type === "employee" && <span className="text-right">사업주</span>}
                    </div>
                    {items.map((item) => (
                      <div key={item.label} className="grid grid-cols-3 text-sm py-2 border-b border-dashed last:border-0">
                        <span>{item.label}</span>
                        <span className="text-right">{item.e.toLocaleString()}원</span>
                        {type === "employee" && <span className="text-right text-muted-foreground">{item.r.toLocaleString()}원</span>}
                      </div>
                    ))}
                    <div className="grid grid-cols-3 text-sm font-bold pt-2">
                      <span>합계</span>
                      <span className="text-right">{result.totalEmployee.toLocaleString()}원</span>
                      {type === "employee" && <span className="text-right">{result.totalEmployer.toLocaleString()}원</span>}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <p className="text-xs text-muted-foreground">
                연간 본인 부담: {(result.totalEmployee * 12).toLocaleString()}원
              </p>

            </>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">급여를 입력하면 4대보험료가 표시됩니다</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
