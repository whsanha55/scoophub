"use client";

import { useState, useMemo } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { calculatePrepaymentFee } from "@/domains/calculators/lib/calculators/loan/prepayment";

function formatKRW(n: number): string {
  if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(1)}억원`;
  if (n >= 10_000) return `${(n / 10_000).toLocaleString()}만원`;
  return `${n.toLocaleString()}원`;
}

const MORTGAGE_DEFAULT_RATE = 1.3;

export default function PrepaymentFeePage() {
  const [balance, setBalance] = useState(25000);
  const [prepaymentAmount, setPrepaymentAmount] = useState(25000);
  const [feeRate, setFeeRate] = useState<number>(MORTGAGE_DEFAULT_RATE);
  const [feePeriodYears, setFeePeriodYears] = useState<number>(5);
  const [elapsedMonths, setElapsedMonths] = useState(12);

  const result = useMemo(
    () =>
      calculatePrepaymentFee({
        balance: balance * 10000,
        prepaymentAmount: prepaymentAmount * 10000,
        feeRate,
        feePeriodYears,
        elapsedDays: elapsedMonths * 30,
      }),
    [balance, prepaymentAmount, feeRate, feePeriodYears, elapsedMonths]
  );

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      <div>
        <h1 className="text-3xl font-bold mb-2">중도상환수수료 계산기</h1>
        <p className="text-muted-foreground">
          대출 잔액, 수수료율, 경과기간을 입력하면 중도상환수수료와 면제 비율을 즉시 계산합니다.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="p-6 bg-card rounded-lg border space-y-5">
          <h2 className="text-xl font-semibold">대출 정보</h2>

          <div className="space-y-2">
            <Label>대출 잔액 (만원)</Label>
            <Input
              type="number"
              value={balance}
              onChange={(e) => {
                const v = Number(e.target.value);
                setBalance(v);
                if (v < prepaymentAmount) setPrepaymentAmount(v);
              }}
              className="text-right"
            />
            <p className="text-sm text-muted-foreground">{(balance / 10000).toFixed(1)}억원</p>
          </div>

          <div className="space-y-2">
            <Label>상환 금액 (만원)</Label>
            <Input
              type="number"
              value={prepaymentAmount}
              onChange={(e) => setPrepaymentAmount(Math.min(Number(e.target.value), balance))}
              className="text-right"
            />
            <div className="flex gap-2">
              <button
                onClick={() => setPrepaymentAmount(balance)}
                className="text-xs px-2 py-1 border rounded hover:bg-accent"
              >
                전액
              </button>
              <button
                onClick={() => setPrepaymentAmount(Math.round(balance / 2))}
                className="text-xs px-2 py-1 border rounded hover:bg-accent"
              >
                50%
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <Label>수수료율 (%)</Label>
            <Input
              type="number"
              value={feeRate}
              onChange={(e) => setFeeRate(Number(e.target.value))}
              className="text-right"
              step={0.01}
            />
            <p className="text-xs text-muted-foreground">주택담보대출 기본 {MORTGAGE_DEFAULT_RATE}%</p>
          </div>

          <div className="space-y-2">
            <Label>수수료 부과기간 (년)</Label>
            <Input
              type="number"
              value={feePeriodYears}
              onChange={(e) => setFeePeriodYears(Number(e.target.value))}
              className="text-right"
            />
          </div>

          <div className="space-y-2">
            <Label>대출 경과기간 (개월)</Label>
            <Slider
              value={[elapsedMonths]}
              min={0}
              max={feePeriodYears * 12 + 12}
              step={1}
              onValueChange={(val) => setElapsedMonths(Array.isArray(val) ? val[0] : val)}
              className="mt-2"
            />
            <div className="flex justify-between text-sm">
              <span>{elapsedMonths}개월 ({(elapsedMonths / 12).toFixed(1)}년)</span>
              <span className="text-muted-foreground">부과기간: {feePeriodYears}년</span>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="p-6 bg-card rounded-lg border space-y-4">
            <h2 className="text-xl font-semibold">수수료 계산 결과</h2>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">수수료 (감면 전)</span>
                <span>{formatKRW(result.grossFee)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">면제 비율</span>
                <span className="text-green-600 dark:text-green-400 font-medium">
                  {(result.exemptionRate * 100).toFixed(1)}%
                </span>
              </div>
              <hr />
              <div className="flex justify-between text-lg font-bold">
                <span>실제 수수료</span>
                <span className={result.netFee === 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}>
                  {result.netFee === 0 ? "면제" : formatKRW(result.netFee)}
                </span>
              </div>
            </div>
          </div>

          <div className="p-4 bg-blue-50 dark:bg-blue-950 rounded-lg border border-blue-200 dark:border-blue-800 text-sm space-y-2">
            <h3 className="font-semibold">수수료 면제 시점</h3>
            <p className="text-blue-700 dark:text-blue-300">
              {result.remainingDays <= 0
                ? "이미 면제"
                : `${result.remainingDays}일 후 면제 (${(() => { const d = new Date(); d.setDate(d.getDate() + result.remainingDays); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })()})`}
            </p>
            <p className="text-xs text-muted-foreground">
              수수료 = 상환금액 × 수수료율 × (잔여일수 / 부과기간일수)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
