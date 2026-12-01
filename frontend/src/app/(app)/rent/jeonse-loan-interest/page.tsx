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
import { calculateJeonseLoan, compareLoanTypes } from "@/domains/calculators/lib/calculators/rent/jeonse-loan";
import { LOAN_TYPES } from "@/domains/calculators/lib/data/rent/rates";
import { formatNumber } from "@/domains/calculators/lib/rent-utils";

export default function JeonseLoanInterestPage() {
  const [deposit, setDeposit] = useState<number | undefined>();
  const [ownCapital, setOwnCapital] = useState<number | undefined>();
  const [loanType, setLoanType] = useState<"general" | "youth" | "newlywed">("general");
  const [loanRate, setLoanRate] = useState<number | undefined>(4.0);
  const [period, setPeriod] = useState<1 | 2 | 4>(2);

  const selectedType = LOAN_TYPES.find((t) => t.id === loanType)!;

  const result = useMemo(() => {
    if (!deposit || deposit <= 0 || ownCapital == null) return null;
    return calculateJeonseLoan({
      jeonseDeposit: deposit,
      ownCapital,
      loanType,
      loanRate: loanRate ?? selectedType.defaultRate,
      loanPeriodYears: period,
    });
  }, [deposit, ownCapital, loanType, loanRate, selectedType, period]);

  const comparison = useMemo(() => {
    if (!deposit || deposit <= 0 || ownCapital == null) return null;
    return compareLoanTypes(deposit, ownCapital, period);
  }, [deposit, ownCapital, period]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">전세대출 이자 계산기</h1>
        <p className="text-muted-foreground">일반/청년/신혼 전세대출 이자를 한눈에 비교</p>
      </div>

      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">대출 조건</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <NumberInput label="전세보증금" value={deposit} onChange={setDeposit} />
              <NumberInput label="자기자본" value={ownCapital} onChange={setOwnCapital}
                helpText={deposit && ownCapital != null ? `대출 필요금: ${formatNumber(Math.max(0, deposit - ownCapital))}만원` : undefined} />
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">대출 유형</Label>
                <Select value={loanType} onValueChange={(v) => {
                  const type = v as typeof loanType;
                  setLoanType(type);
                  const info = LOAN_TYPES.find((t) => t.id === type)!;
                  setLoanRate(info.defaultRate);
                }}>
                  <SelectTrigger><SelectValue>{selectedType.label} ({selectedType.defaultRate}%)</SelectValue></SelectTrigger>
                  <SelectContent>
                    {LOAN_TYPES.map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.label} ({t.defaultRate}%)</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <NumberInput label="대출 금리" value={loanRate} onChange={setLoanRate} suffix="%" />
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">대출 기간</Label>
                <Select value={String(period)} onValueChange={(v) => setPeriod(Number(v) as 1 | 2 | 4)}>
                  <SelectTrigger><SelectValue>{(v) => `${v}년`}</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1년</SelectItem>
                    <SelectItem value="2">2년</SelectItem>
                    <SelectItem value="4">4년</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {result && (
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">계산 결과</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {result.loanAmount === 0 ? (
                  <p className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">대출이 필요 없습니다</p>
                ) : (
                  <div className="space-y-2">
                    <div className="flex justify-between"><span className="text-muted-foreground">대출금액</span><span className="font-medium">{formatNumber(result.loanAmount)}만원</span></div>
                    {result.extraCapitalNeeded > 0 && (
                      <div className="flex justify-between text-amber-600"><span>추가 자기자본 필요</span><span className="font-medium">{formatNumber(result.extraCapitalNeeded)}만원</span></div>
                    )}
                    <div className="flex justify-between"><span className="text-muted-foreground">월 이자</span><span className="font-semibold text-lg">{formatNumber(Math.round(result.monthlyInterest * 10) / 10)}만원</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">총 이자 ({period}년)</span><span className="font-medium">{formatNumber(Math.round(result.totalInterest))}만원</span></div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {comparison && (
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">유형별 비교</CardTitle></CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2 font-medium">유형</th>
                      <th className="text-right py-2 font-medium">대출금</th>
                      <th className="text-right py-2 font-medium">금리</th>
                      <th className="text-right py-2 font-medium">월 이자</th>
                      <th className="text-right py-2 font-medium">총 이자</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.map((row) => (
                      <tr key={row.type.id} className={`border-b last:border-0 ${row.type.id === loanType ? "bg-muted/50" : ""}`}>
                        <td className="py-2">{row.type.label}</td>
                        <td className="py-2 text-right">{formatNumber(row.loanAmount)}만</td>
                        <td className="py-2 text-right">{row.type.defaultRate}%</td>
                        <td className="py-2 text-right">{formatNumber(Math.round(row.monthlyInterest * 10) / 10)}만</td>
                        <td className="py-2 text-right font-medium">{formatNumber(Math.round(row.totalInterest))}만</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
