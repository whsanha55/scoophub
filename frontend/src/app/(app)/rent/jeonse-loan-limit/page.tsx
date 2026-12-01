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
import { calculateLoanLimit } from "@/domains/calculators/lib/calculators/rent/loan-limit";
import { LOAN_TYPES } from "@/domains/calculators/lib/data/rent/rates";
import { formatNumber, formatManwon } from "@/domains/calculators/lib/rent-utils";

export default function LoanLimitPage() {
  const [annualIncome, setAnnualIncome] = useState<number | undefined>();
  const [existingMonthlyPayment, setExistingMonthlyPayment] = useState<number | undefined>(0);
  const [jeonseDeposit, setJeonseDeposit] = useState<number | undefined>();
  const [loanType, setLoanType] = useState<"general" | "youth" | "newlywed">("general");
  const [loanRate, setLoanRate] = useState<number | undefined>(4.0);
  const [dsrLimit, setDsrLimit] = useState<30 | 40 | 50>(40);

  const selectedLoanType = LOAN_TYPES.find((t) => t.id === loanType)!;

  const result = useMemo(() => {
    if (!annualIncome || annualIncome <= 0) return null;
    if (!jeonseDeposit || jeonseDeposit <= 0) return null;
    if (!loanRate || loanRate <= 0) return null;
    return calculateLoanLimit({
      annualIncome,
      existingMonthlyPayment: existingMonthlyPayment ?? 0,
      jeonseDeposit,
      loanType,
      loanRate,
      dsrLimit,
    });
  }, [annualIncome, existingMonthlyPayment, jeonseDeposit, loanType, loanRate, dsrLimit]);

  const dsrColor = (dsr: number) => {
    if (dsr < 30) return "text-emerald-600 dark:text-emerald-400";
    if (dsr < 40) return "text-amber-600";
    return "text-red-600 dark:text-red-400";
  };

  const dsrBgColor = (dsr: number) => {
    if (dsr < 30) return "bg-emerald-500";
    if (dsr < 40) return "bg-amber-500";
    return "bg-red-500 dark:bg-red-600";
  };

  const limitingFactorLabel = (factor: "dsr" | "type_limit" | "deposit") => {
    switch (factor) {
      case "dsr": return "DSR 한도";
      case "type_limit": return "대출 유형 한도";
      case "deposit": return "보증금 금액";
    }
  };

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">전세대출 한도 계산기</h1>
        <p className="text-muted-foreground">DSR 기반 전세대출 가능 한도 추정</p>
      </div>

      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">소득 및 대출 조건</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <NumberInput label="총급여(연)" value={annualIncome} onChange={setAnnualIncome} />
              <NumberInput label="기존대출 월상환액" value={existingMonthlyPayment} onChange={setExistingMonthlyPayment} />
              <NumberInput label="전세보증금" value={jeonseDeposit} onChange={setJeonseDeposit} />
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">대출 유형</Label>
                <Select value={loanType} onValueChange={(v) => {
                  const type = v as "general" | "youth" | "newlywed";
                  setLoanType(type);
                  const info = LOAN_TYPES.find((t) => t.id === type)!;
                  setLoanRate(info.defaultRate);
                }}>
                  <SelectTrigger><SelectValue>{selectedLoanType.label}</SelectValue></SelectTrigger>
                  <SelectContent>
                    {LOAN_TYPES.map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  한도 {formatManwon(selectedLoanType.maxAmount)} / 금리 {selectedLoanType.rateRange[0]}~{selectedLoanType.rateRange[1]}%
                </p>
              </div>
              <NumberInput label="대출 금리" value={loanRate} onChange={setLoanRate} suffix="%" />
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">DSR 기준</Label>
                <Select value={String(dsrLimit)} onValueChange={(v) => setDsrLimit(Number(v) as 30 | 40 | 50)}>
                  <SelectTrigger><SelectValue>{(v) => ({ "30": "30% (보수적)", "40": "40% (일반)", "50": "50% (완화)" } as Record<string, string>)[v]}</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="30">30% (보수적)</SelectItem>
                    <SelectItem value="40">40% (일반)</SelectItem>
                    <SelectItem value="50">50% (완화)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {result && (
            <div className="space-y-4">
              <div className="rounded-lg border bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800 p-4 text-center">
                <p className="text-sm text-muted-foreground mb-1">최대 대출 가능 금액</p>
                <p className="text-2xl font-bold text-blue-700 dark:text-blue-300">{formatManwon(result.maxLoan)}</p>
                <p className="text-xs text-muted-foreground mt-1">제한 요인: {limitingFactorLabel(result.limitingFactor)}</p>
              </div>

              <Card>
                <CardHeader className="pb-3"><CardTitle className="text-base">DSR 현황</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-end justify-between">
                    <span className="text-sm text-muted-foreground">실질 DSR</span>
                    <span className={`text-2xl font-bold ${dsrColor(result.actualDSR)}`}>{result.actualDSR}%</span>
                  </div>
                  <div className="relative h-4 bg-muted rounded-full overflow-hidden">
                    <div
                      className={`absolute left-0 top-0 h-full rounded-full transition-all ${dsrBgColor(result.actualDSR)}`}
                      style={{ width: `${Math.min(result.actualDSR, 100)}%` }}
                    />
                    <div className="absolute top-0 h-full w-0.5 bg-foreground/50" style={{ left: `${dsrLimit}%` }} />
                  </div>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>0%</span>
                    <span>기준 {dsrLimit}%</span>
                    <span>100%</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3"><CardTitle className="text-base">산출 내역</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">연 최대 상환 가능액</span><span>{formatNumber(Math.round(result.maxAnnualPayment))}만원</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">기존대출 연 상환액</span><span>{formatNumber((existingMonthlyPayment ?? 0) * 12)}만원</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">여유 상환 가능액</span><span>{formatNumber(Math.round(result.availableAnnualPayment))}만원</span></div>
                  <div className="border-t pt-2 flex justify-between"><span className="text-muted-foreground">DSR 기준 한도</span><span>{formatManwon(result.maxLoanByDSR)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">유형별 한도</span><span>{formatManwon(result.maxLoanByType)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">보증금</span><span>{formatManwon(jeonseDeposit!)}</span></div>
                  <div className="border-t pt-2 flex justify-between text-base font-semibold"><span>최종 한도</span><span>{formatManwon(result.maxLoan)}</span></div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
