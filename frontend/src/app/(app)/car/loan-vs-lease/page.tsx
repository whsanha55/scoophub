"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { calculateLoanVsLease } from "@/domains/calculators/lib/calculators/car/loan-vs-lease";
import type { LoanVsLeaseResult } from "@/domains/calculators/lib/data/car/types";
import { formatKRW } from "@/domains/calculators/lib/shared";

export default function LoanVsLeasePage() {
  const [vehiclePrice, setVehiclePrice] = useState<number | undefined>();
  const [loanMonths, setLoanMonths] = useState<number>(60);
  const [loanRate, setLoanRate] = useState<number>(5);
  const [downPayment, setDownPayment] = useState<number>(0);
  const [leaseMonths, setLeaseMonths] = useState<number>(48);
  const [leaseDeposit, setLeaseDeposit] = useState<number>(0);
  const [residualRate, setResidualRate] = useState<number>(40);
  const [leaseRate, setLeaseRate] = useState<number>(6);

  const result: LoanVsLeaseResult | null = useMemo(() => {
    if (!vehiclePrice) return null;
    return calculateLoanVsLease({
      vehiclePrice,
      loan: { months: loanMonths, rate: loanRate, downPayment },
      lease: { months: leaseMonths, deposit: leaseDeposit, residualRate, leaseRate },
    });
  }, [vehiclePrice, loanMonths, loanRate, downPayment, leaseMonths, leaseDeposit, residualRate, leaseRate]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold mb-2">할부 vs 리스 비교</h1>
      <p className="text-muted-foreground mb-6">
        자동차 할부와 리스의 월 납입금, 총 납입액을 비교하세요.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Input */}
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-lg">차량 가격</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Label>차량 가격 (만원)</Label>
                <Input type="number" value={vehiclePrice ?? ""} onChange={(e) => setVehiclePrice(e.target.value ? Number(e.target.value) : undefined)} placeholder="예: 3,000" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-lg">할부 조건</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>할부 기간</Label>
                <select value={loanMonths} onChange={(e) => setLoanMonths(Number(e.target.value))} className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm">
                  {[24, 36, 48, 60, 72, 84].map((m) => (<option key={m} value={m}>{m}개월</option>))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>금리 (연 %)</Label>
                  <Input type="number" value={loanRate} onChange={(e) => setLoanRate(Number(e.target.value))} step={0.1} />
                </div>
                <div className="space-y-2">
                  <Label>선수금 (만원)</Label>
                  <Input type="number" value={downPayment} onChange={(e) => setDownPayment(Number(e.target.value))} />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-lg">리스 조건</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>리스 기간</Label>
                <select value={leaseMonths} onChange={(e) => setLeaseMonths(Number(e.target.value))} className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm">
                  {[24, 36, 48, 60].map((m) => (<option key={m} value={m}>{m}개월</option>))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>보증금 (만원)</Label>
                  <Input type="number" value={leaseDeposit} onChange={(e) => setLeaseDeposit(Number(e.target.value))} />
                </div>
                <div className="space-y-2">
                  <Label>잔존가치율 (%)</Label>
                  <Input type="number" value={residualRate} onChange={(e) => setResidualRate(Number(e.target.value))} />
                </div>
                <div className="space-y-2">
                  <Label>리스료율 (연 %)</Label>
                  <Input type="number" value={leaseRate} onChange={(e) => setLeaseRate(Number(e.target.value))} step={0.1} />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Result */}
        {result ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Card>
                <CardContent className="p-4 text-center">
                  <p className="text-sm text-muted-foreground mb-1">할부</p>
                  <p className="text-xl font-bold">월 {formatKRW(result.loan.monthlyPayment)}</p>
                  <p className="text-sm text-muted-foreground mt-2">총 {formatKRW(result.loan.totalPayment)}</p>
                  <p className="text-xs text-green-600 dark:text-green-400 mt-1">완납 후 소유권 본인</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 text-center">
                  <p className="text-sm text-muted-foreground mb-1">리스</p>
                  <p className="text-xl font-bold">월 {formatKRW(result.lease.monthlyPayment)}</p>
                  <p className="text-sm text-muted-foreground mt-2">총 {formatKRW(result.lease.totalPayment)}</p>
                  <p className="text-xs text-yellow-600 dark:text-yellow-400 mt-1">소유권 리스사</p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardContent className="p-4 text-center">
                <p className="text-sm text-muted-foreground">총 납입액 차이</p>
                <p className="text-2xl font-bold">{formatKRW(result.difference)}</p>
                <p className="text-sm text-muted-foreground">
                  {result.loan.totalPayment < result.lease.totalPayment ? "할부가 더 저렴" : "리스가 더 저렴"}
                </p>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card>
            <CardContent className="flex items-center justify-center h-48 text-muted-foreground">
              차량 가격과 조건을 입력하면 결과가 표시됩니다.
            </CardContent>
          </Card>
        )}
      </div>

      <p className="text-xs text-muted-foreground mt-6">
        실제 리스료는 리스사·조건에 따라 다릅니다. 참고용으로만 활용하세요.
      </p>
    </div>
  );
}
