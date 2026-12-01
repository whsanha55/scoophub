"use client";

import { useState, useMemo } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { calculateRefinance } from "@/domains/calculators/lib/calculators/loan/refinance";
import type { RepaymentMethod } from "@/domains/calculators/lib/data/loan/types";
import Link from "next/link";

const REPAYMENT_LABELS: Record<string, string> = {
  equal_payment: "원리금균등",
  equal_principal: "원금균등",
  bullet: "만기일시",
};

function formatKRW(n: number): string {
  if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(1)}억원`;
  if (n >= 10_000) return `${(n / 10_000).toLocaleString()}만원`;
  return `${n.toLocaleString()}원`;
}

export default function RefinancePage() {
  const [existing, setExisting] = useState({
    balance: 25000,
    annualRate: 4.5,
    remainingYears: 25,
    repaymentMethod: "equal_payment" as RepaymentMethod,
    prepaymentFeeRate: 1.3,
    elapsedMonths: 12,
    feePeriodYears: 5,
  });

  const [newLoan, setNewLoan] = useState({
    annualRate: 3.5,
    termYears: 25,
    repaymentMethod: "equal_payment" as RepaymentMethod,
  });

  const result = useMemo(
    () => calculateRefinance({ existing, new: newLoan }),
    [existing, newLoan]
  );

  const verdictInfo = (() => {
    switch (result.verdict) {
      case "refinance":
        return { text: "갈아타세요!", color: "text-green-600 dark:text-green-400", bg: "bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800" };
      case "keep":
        return { text: "유지하세요", color: "text-red-600 dark:text-red-400", bg: "bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800" };
      case "neutral":
        return { text: "거의 차이 없음", color: "text-yellow-600 dark:text-yellow-400", bg: "bg-yellow-50 dark:bg-yellow-950 border-yellow-200 dark:border-yellow-800" };
    }
  })();

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div>
        <h1 className="text-3xl font-bold mb-2">대환대출 시뮬레이터</h1>
        <p className="text-muted-foreground">
          기존 대출과 신규 대출 조건을 비교하여 중도상환수수료 포함 총비용 차이를 확인합니다.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* 기존 대출 */}
        <div className="p-6 bg-card rounded-lg border space-y-4">
          <h2 className="text-xl font-semibold">기존 대출</h2>
          <div className="space-y-2">
            <Label>대출 잔액 (만원)</Label>
            <Input type="number" value={existing.balance}
              onChange={(e) => setExisting({ ...existing, balance: Number(e.target.value) })} className="text-right" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>현재 금리 (%)</Label>
              <Input type="number" value={existing.annualRate} step={0.1}
                onChange={(e) => setExisting({ ...existing, annualRate: Number(e.target.value) })} className="text-right" />
            </div>
            <div className="space-y-2">
              <Label>잔여기간 (년)</Label>
              <Input type="number" value={existing.remainingYears}
                onChange={(e) => setExisting({ ...existing, remainingYears: Number(e.target.value) })} className="text-right" />
            </div>
          </div>
          <div className="space-y-2">
            <Label>상환 방식</Label>
            <Select value={existing.repaymentMethod}
              onValueChange={(v) => v && setExisting({ ...existing, repaymentMethod: v as RepaymentMethod })}>
              <SelectTrigger><SelectValue>{(v) => REPAYMENT_LABELS[v]}</SelectValue></SelectTrigger>
              <SelectContent>
                {Object.entries(REPAYMENT_LABELS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>수수료율 (%)</Label>
              <Input type="number" value={existing.prepaymentFeeRate} step={0.01}
                onChange={(e) => setExisting({ ...existing, prepaymentFeeRate: Number(e.target.value) })} className="text-right" />
            </div>
            <div className="space-y-2">
              <Label>경과 개월</Label>
              <Input type="number" value={existing.elapsedMonths}
                onChange={(e) => setExisting({ ...existing, elapsedMonths: Number(e.target.value) })} className="text-right" />
            </div>
            <div className="space-y-2">
              <Label>부과기간(년)</Label>
              <Input type="number" value={existing.feePeriodYears}
                onChange={(e) => setExisting({ ...existing, feePeriodYears: Number(e.target.value) })} className="text-right" />
            </div>
          </div>
        </div>

        {/* 신규 대출 */}
        <div className="p-6 bg-card rounded-lg border space-y-4">
          <h2 className="text-xl font-semibold">신규 대출</h2>
          <div className="space-y-2">
            <Label>대출 금리 (%)</Label>
            <Input type="number" value={newLoan.annualRate} step={0.1}
              onChange={(e) => setNewLoan({ ...newLoan, annualRate: Number(e.target.value) })} className="text-right" />
          </div>
          <div className="space-y-2">
            <Label>대출 기간 (년)</Label>
            <Select value={String(newLoan.termYears)}
              onValueChange={(v) => v && setNewLoan({ ...newLoan, termYears: Number(v) })}>
              <SelectTrigger><SelectValue>{(v) => `${v}년`}</SelectValue></SelectTrigger>
              <SelectContent>
                {[5, 10, 15, 20, 25, 30, 35, 40].map((y) => (
                  <SelectItem key={y} value={String(y)}>{y}년</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>상환 방식</Label>
            <Select value={newLoan.repaymentMethod}
              onValueChange={(v) => v && setNewLoan({ ...newLoan, repaymentMethod: v as RepaymentMethod })}>
              <SelectTrigger><SelectValue>{(v) => REPAYMENT_LABELS[v]}</SelectValue></SelectTrigger>
              <SelectContent>
                {Object.entries(REPAYMENT_LABELS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* 결과 */}
      <div className={`p-6 rounded-lg border-2 text-center ${verdictInfo.bg}`}>
        <h2 className={`text-3xl font-bold ${verdictInfo.color}`}>{verdictInfo.text}</h2>
        {result.savings !== 0 && (
          <p className="text-lg mt-2">
            {result.savings > 0 ? "절약" : "추가 비용"}: <strong>{formatKRW(Math.abs(result.savings))}</strong>
          </p>
        )}
        {result.breakEvenMonth && (
          <p className="text-sm text-muted-foreground mt-1">
            손익분기점: {result.breakEvenMonth}개월 ({(result.breakEvenMonth / 12).toFixed(1)}년)
          </p>
        )}
      </div>

      {/* 비교 테이블 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 bg-card rounded-lg border">
          <h3 className="font-semibold text-lg mb-3">기존 유지</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">잔여 이자</span>
              <span>{formatKRW(result.existingTotalInterest)}</span>
            </div>
            <hr />
            <div className="flex justify-between font-semibold">
              <span>총비용</span>
              <span>{formatKRW(result.existingTotalCost)}</span>
            </div>
          </div>
        </div>
        <div className="p-5 bg-card rounded-lg border">
          <h3 className="font-semibold text-lg mb-3">대환</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">신규 총이자</span>
              <span>{formatKRW(result.newTotalInterest)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">중도상환수수료</span>
              <span className="text-red-600 dark:text-red-400">+{formatKRW(result.prepaymentFee)}</span>
            </div>
            <hr />
            <div className="flex justify-between font-semibold">
              <span>총비용</span>
              <span>{formatKRW(result.newTotalCost)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 링크 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link href="/loan/dsr"
          className="block p-4 rounded-lg border hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950 transition">
          <h3 className="font-semibold text-blue-600 dark:text-blue-400">DSR도 확인해보세요</h3>
          <p className="text-sm text-muted-foreground mt-1">대환대출 후 DSR 비율과 대출 한도를 확인합니다.</p>
        </Link>
        <Link href="/loan/prepayment-fee"
          className="block p-4 rounded-lg border hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950 transition">
          <h3 className="font-semibold text-blue-600 dark:text-blue-400">중도상환수수료 계산</h3>
          <p className="text-sm text-muted-foreground mt-1">중도상환수수료와 면제 비율을 자세히 확인합니다.</p>
        </Link>
      </div>
    </div>
  );
}
