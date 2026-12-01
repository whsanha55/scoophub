"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { calculateDSR } from "@/domains/calculators/lib/calculators/loan/dsr";
import { DEFAULT_DSR_INPUT, LOAN_TYPE_LABELS, REPAYMENT_METHOD_LABELS } from "@/domains/calculators/lib/data/loan/constants";
import type { LoanType, RepaymentMethod } from "@/domains/calculators/lib/data/loan/types";
import { formatKRW } from "@/domains/calculators/lib/shared";
import Link from "next/link";

interface ExistingLoan {
  type: LoanType;
  balance: number;
  annualRate: number;
  remainingYears: number;
  repaymentMethod: RepaymentMethod;
}

export default function DSRPage() {
  const [annualIncome, setAnnualIncome] = useState<number>(DEFAULT_DSR_INPUT.annualIncome);
  const [region, setRegion] = useState<"capital" | "non_capital">(DEFAULT_DSR_INPUT.region);
  const [newLoan, setNewLoan] = useState<{
    type: LoanType;
    amount: number;
    annualRate: number;
    termYears: number;
    repaymentMethod: RepaymentMethod;
  }>(JSON.parse(JSON.stringify(DEFAULT_DSR_INPUT.newLoan)));
  const [existingLoans, setExistingLoans] = useState<ExistingLoan[]>([]);

  const result = useMemo(() => calculateDSR({
    annualIncome,
    newLoan,
    existingLoans,
    region,
  }), [annualIncome, region, newLoan, existingLoans]);

  const addExistingLoan = () => {
    setExistingLoans([...existingLoans, { type: "credit", balance: 5000, annualRate: 5.0, remainingYears: 5, repaymentMethod: "equal_payment" }]);
  };
  const removeExistingLoan = (index: number) => {
    setExistingLoans(existingLoans.filter((_, i) => i !== index));
  };
  const updateExistingLoan = (index: number, field: keyof ExistingLoan, value: number | string | null) => {
    setExistingLoans(existingLoans.map((loan, i) => i === index ? { ...loan, [field]: value } : loan));
  };

  const getDSRColor = (dsr: number) => {
    if (dsr <= 32) return "bg-green-500";
    if (dsr <= 40) return "bg-yellow-500";
    return "bg-red-500";
  };
  const getStatusInfo = () => {
    switch (result.status) {
      case "safe": return { text: "안전", color: "text-green-600 dark:text-green-400" };
      case "caution": return { text: "주의", color: "text-yellow-600 dark:text-yellow-400" };
      case "over": return { text: "초과", color: "text-red-600 dark:text-red-400" };
    }
  };
  const statusInfo = getStatusInfo();

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div>
        <h1 className="text-3xl font-bold mb-2">DSR 계산기</h1>
        <p className="text-muted-foreground">
          연소득과 대출 정보를 입력하면 DSR 비율과 대출 가능 한도를 계산합니다. 2026년 스트레스DSR 3단계 자동 반영.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="text-xl">기본 정보</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>연소득 (만원)</Label>
                <div className="flex items-center gap-4">
                  <Slider value={[annualIncome]} min={1000} max={100000} step={100} onValueChange={(val) => setAnnualIncome(Array.isArray(val) ? val[0] : val)} className="flex-1" />
                  <Input type="number" value={annualIncome} onChange={(e) => setAnnualIncome(Number(e.target.value))} className="w-28 text-right" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>지역</Label>
                <div className="flex gap-4">
                  {(["capital", "non_capital"] as const).map((r) => (
                    <button key={r} onClick={() => setRegion(r)} className={`flex-1 py-2 px-4 rounded-lg border text-sm ${region === r ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}>
                      {r === "capital" ? "수도권" : "비수도권"}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-xl">신규 대출</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>대출 유형</Label>
                  <Select value={newLoan.type} onValueChange={(v) => setNewLoan({ ...newLoan, type: v as typeof newLoan.type })}>
                    <SelectTrigger><SelectValue>{(v) => LOAN_TYPE_LABELS[v]}</SelectValue></SelectTrigger>
                    <SelectContent>
                      {Object.entries(LOAN_TYPE_LABELS).map(([k, v]) => (<SelectItem key={k} value={k}>{v}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>상환 방식</Label>
                  <Select value={newLoan.repaymentMethod} onValueChange={(v) => setNewLoan({ ...newLoan, repaymentMethod: v as RepaymentMethod })}>
                    <SelectTrigger><SelectValue>{(v) => REPAYMENT_METHOD_LABELS[v]}</SelectValue></SelectTrigger>
                    <SelectContent>
                      {Object.entries(REPAYMENT_METHOD_LABELS).map(([k, v]) => (<SelectItem key={k} value={k}>{v}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>희망 대출금액 (만원)</Label>
                <Input type="number" value={newLoan.amount} onChange={(e) => setNewLoan({ ...newLoan, amount: Number(e.target.value) })} className="text-right" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>대출 금리 (%)</Label>
                  <Input type="number" value={newLoan.annualRate} onChange={(e) => setNewLoan({ ...newLoan, annualRate: Number(e.target.value) })} className="text-right" step={0.1} />
                </div>
                <div className="space-y-2">
                  <Label>대출 기간 (년)</Label>
                  <Select value={String(newLoan.termYears)} onValueChange={(v) => setNewLoan({ ...newLoan, termYears: Number(v) })}>
                    <SelectTrigger><SelectValue>{(v) => `${v}년`}</SelectValue></SelectTrigger>
                    <SelectContent>
                      {[5, 10, 15, 20, 25, 30, 35, 40].map((y) => (<SelectItem key={y} value={String(y)}>{y}년</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-xl">기존 대출</CardTitle>
                <button onClick={addExistingLoan} className="text-sm text-blue-600 dark:text-blue-400 hover:text-blue-800">+ 대출 추가</button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {existingLoans.length === 0 && <p className="text-sm text-muted-foreground">기존 대출이 없습니다.</p>}
              {existingLoans.map((loan, i) => (
                <div key={i} className="p-4 border rounded-lg space-y-3 relative">
                  <button onClick={() => removeExistingLoan(i)} className="absolute top-2 right-2 text-red-500 hover:text-red-700 text-sm">삭제</button>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">대출 유형</Label>
                      <Select value={loan.type} onValueChange={(v) => updateExistingLoan(i, "type", v ?? "")}>
                        <SelectTrigger><SelectValue>{(v) => LOAN_TYPE_LABELS[v]}</SelectValue></SelectTrigger>
                        <SelectContent>
                          {Object.entries(LOAN_TYPE_LABELS).map(([k, v]) => (<SelectItem key={k} value={k}>{v}</SelectItem>))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">잔액 (만원)</Label>
                      <Input type="number" value={loan.balance} onChange={(e) => updateExistingLoan(i, "balance", Number(e.target.value))} className="text-right" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">연이율 (%)</Label>
                      <Input type="number" value={loan.annualRate} onChange={(e) => updateExistingLoan(i, "annualRate", Number(e.target.value))} className="text-right" step={0.1} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">잔여기간 (년)</Label>
                      <Input type="number" value={loan.remainingYears} onChange={(e) => updateExistingLoan(i, "remainingYears", Number(e.target.value))} className="text-right" />
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="text-xl">DSR 결과</CardTitle></CardHeader>
            <CardContent>
              <div className="text-center mb-4">
                <div className="text-4xl font-bold"><span className={statusInfo.color}>{result.totalDSR}%</span></div>
                <p className={`text-sm font-medium ${statusInfo.color}`}>{statusInfo.text}</p>
              </div>
              <div className="relative h-6 bg-muted rounded-full overflow-hidden mb-2">
                <div className={`h-full ${getDSRColor(result.totalDSR)} transition-all`} style={{ width: `${Math.min(result.totalDSR / 60 * 100, 100)}%` }} />
                <div className="absolute top-0 h-full border-r-2 border-red-600" style={{ left: `${40 / 60 * 100}%` }} />
                <div className="absolute top-0 h-full border-r-2 border-red-800 border-dashed" style={{ left: `${50 / 60 * 100}%` }} />
              </div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>0%</span>
                <span className="text-red-600">40% (은행)</span>
                <span className="text-red-800">50% (비은행)</span>
                <span>60%</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">DSR 구성</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex justify-between text-sm"><span>기존 대출 DSR</span><span className="font-medium">{result.existingDSR}%</span></div>
              <div className="flex justify-between text-sm"><span>신규 대출 DSR</span><span className="font-medium">{result.newLoanDSR}%</span></div>
              <hr />
              <div className="flex justify-between font-semibold"><span>합산 DSR</span><span className={statusInfo.color}>{result.totalDSR}%</span></div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">대출 가능 한도 (DSR 40% 기준)</CardTitle></CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{formatKRW(result.maxLoanAmount)}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">스트레스DSR 비교</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">가산금리 +{result.stressDSR.addedRate}%p 적용 ({region === "capital" ? "수도권" : "비수도권"})</p>
              <div className="space-y-2">
                <div className="flex justify-between text-sm"><span>미적용 DSR</span><span className="font-medium">{result.totalDSR}%</span></div>
                <div className="flex justify-between text-sm"><span>적용 DSR</span><span className="font-medium text-red-600">{result.stressDSR.totalDSRWithStress}%</span></div>
                <hr />
                <div className="flex justify-between text-sm"><span>미적용 한도</span><span>{formatKRW(result.maxLoanAmount)}</span></div>
                <div className="flex justify-between text-sm"><span>적용 한도</span><span className="text-red-600">{formatKRW(result.stressDSR.maxLoanWithStress)}</span></div>
                <div className="flex justify-between text-sm font-semibold"><span>한도 감소</span><span className="text-red-600">-{formatKRW(result.stressDSR.limitReduction)}</span></div>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-3">
            <Link href="/loan/repayment-methods" className="block p-4 rounded-lg border hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950 transition">
              <h3 className="font-semibold text-blue-600 dark:text-blue-400">상환 방식별 비교</h3>
              <p className="text-sm text-muted-foreground mt-1">원리금균등, 원금균등, 만기일시 상환방식별 월납입금과 총이자를 비교합니다.</p>
            </Link>
            <Link href="/loan/refinance" className="block p-4 rounded-lg border hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950 transition">
              <h3 className="font-semibold text-blue-600 dark:text-blue-400">대환대출 검토</h3>
              <p className="text-sm text-muted-foreground mt-1">갈아타면 이득인지, 중도상환수수료 포함 총비용을 비교합니다.</p>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
