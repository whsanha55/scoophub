"use client";

import { decodeShareParams } from "@/domains/calculators/lib/shared";

import { useState, useMemo, useEffect } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";

// Income tax brackets (2024)
const TAX_BRACKETS = [
  { limit: 14_000_000, rate: 0.06, deduction: 0 },
  { limit: 50_000_000, rate: 0.15, deduction: 1_260_000 },
  { limit: 88_000_000, rate: 0.24, deduction: 5_760_000 },
  { limit: 150_000_000, rate: 0.35, deduction: 15_440_000 },
  { limit: 300_000_000, rate: 0.38, deduction: 19_940_000 },
  { limit: 500_000_000, rate: 0.40, deduction: 25_940_000 },
  { limit: 1_000_000_000, rate: 0.42, deduction: 35_940_000 },
  { limit: Infinity, rate: 0.45, deduction: 65_940_000 },
];

function calcIncomeTax(taxableIncome: number): number {
  for (const bracket of TAX_BRACKETS) {
    if (taxableIncome <= bracket.limit) {
      return Math.max(0, Math.round(taxableIncome * bracket.rate - bracket.deduction));
    }
  }
  return 0;
}

interface TaxSummary {
  label: string;
  withheld: number;
  incomeTax: number;
  vatPayable: number;
  totalBurden: number;
  netIncome: number;
}

function calcFreelancer(revenue: number): TaxSummary {
  const withheld = Math.round(revenue * 0.033);
  const expenseRate = 0.641; // 단순경비율 64.1% (기타 자영업 기준)
  const income = revenue * (1 - expenseRate);
  const personalExemption = 1_500_000; // 기본공제 1인
  const taxableIncome = Math.max(0, income - personalExemption);
  const incomeTax = calcIncomeTax(taxableIncome);
  const localTax = Math.round(incomeTax * 0.1);
  const totalTax = incomeTax + localTax;
  return {
    label: "프리랜서 (3.3% 원천징수)",
    withheld,
    incomeTax: totalTax,
    vatPayable: 0,
    totalBurden: totalTax,
    netIncome: revenue - totalTax,
  };
}

function calcGeneralBiz(revenue: number): TaxSummary {
  const vatSales = Math.round(revenue * 0.1);
  const estimatedPurchaseRate = 0.3; // assume 30% purchase ratio
  const vatPurchase = Math.round(revenue * estimatedPurchaseRate * 0.1);
  const vatPayable = Math.max(0, vatSales - vatPurchase);
  const expenses = Math.round(revenue * estimatedPurchaseRate);
  const income = revenue - expenses;
  const personalExemption = 1_500_000;
  const taxableIncome = Math.max(0, income - personalExemption);
  const incomeTax = calcIncomeTax(taxableIncome);
  const localTax = Math.round(incomeTax * 0.1);
  const totalTax = incomeTax + localTax;
  return {
    label: "일반과세 사업자",
    withheld: 0,
    incomeTax: totalTax,
    vatPayable,
    totalBurden: totalTax + vatPayable,
    netIncome: revenue - totalTax - vatPayable,
  };
}

function calcSimplifiedBiz(revenue: number): TaxSummary {
  // 간이과세: 서비스업 부가가치율 30%
  const vatPayable = Math.round(revenue * 0.1 * 0.3);
  const expenseRate = 0.641;
  const income = revenue * (1 - expenseRate);
  const personalExemption = 1_500_000;
  const taxableIncome = Math.max(0, income - personalExemption);
  const incomeTax = calcIncomeTax(taxableIncome);
  const localTax = Math.round(incomeTax * 0.1);
  const totalTax = incomeTax + localTax;
  return {
    label: "간이과세 사업자",
    withheld: 0,
    incomeTax: totalTax,
    vatPayable,
    totalBurden: totalTax + vatPayable,
    netIncome: revenue - totalTax - vatPayable,
  };
}

const PROS_CONS = [
  {
    type: "프리랜서 (3.3%)",
    pros: ["사업자 등록 불필요", "세금 처리가 간단", "발주처에서 원천징수 처리"],
    cons: ["부가세 세액공제 불가", "경비 증빙 한계", "신용 대출 시 소득 증명 어려움"],
  },
  {
    type: "일반과세 사업자",
    pros: ["매입세액 공제 가능", "각종 경비 처리 가능", "소득 증명 용이"],
    cons: ["부가세 신고·납부 의무", "세무 관리 복잡", "초기 세금 부담 클 수 있음"],
  },
  {
    type: "간이과세 사업자",
    pros: ["부가세 부담 경감", "소규모 사업자에 유리", "세금 계산 단순"],
    cons: ["연 매출 1억 400만원 초과 시 전환 필요", "매입세액 공제 제한", "세금계산서 발행 불가"],
  },
];

export default function BusinessVsFreelancerPage() {
  const [revenue, setRevenue] = useState<number | undefined>();

  // 마운트 시점에 URL 공유 파라미터를 복원하는 의도적 패턴이라 effect에서 setState한다.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    if (p.revenue) setRevenue(Number(p.revenue));
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const results = useMemo<TaxSummary[] | null>(() => {
    if (!revenue) return null;
    const rev = revenue * 10_000;
    return [calcFreelancer(rev), calcGeneralBiz(rev), calcSimplifiedBiz(rev)];
  }, [revenue]);

  const colors = [
    "border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/50",
    "border-orange-200 bg-orange-50/50",
    "border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-950/50",
  ];

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">사업자 vs 프리랜서 비교</h1>
        <p className="text-muted-foreground">동일 수입 기준 프리랜서와 사업자의 세금을 비교합니다</p>
      </div>

      <div className="mb-6 max-w-sm">
        <NumberInput
          label="연간 수입 (만원)"
          value={revenue}
          onChange={setRevenue}
          suffix="만원"
          placeholder="예: 5000"
        />
        <p className="text-xs text-muted-foreground mt-1">
          * 단순 비교 목적의 추정값입니다. 업종·경비에 따라 크게 다를 수 있습니다.
        </p>
      </div>

      {results ? (
        <div className="space-y-6">
          {/* Comparison cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4" aria-live="polite">
            {results.map((r, i) => (
              <Card key={i} className={colors[i]}>
                <CardContent className="py-5">
                  <p className="text-sm font-semibold mb-3">{r.label}</p>
                  <div className="space-y-1.5 text-sm">
                    {r.withheld > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">원천징수 (3.3%)</span>
                        <span>{r.withheld.toLocaleString("ko-KR")}원</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">소득세+지방세</span>
                      <span>{r.incomeTax.toLocaleString("ko-KR")}원</span>
                    </div>
                    {r.vatPayable > 0 && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">부가세</span>
                        <span>{r.vatPayable.toLocaleString("ko-KR")}원</span>
                      </div>
                    )}
                    <div className="flex justify-between border-t pt-2 font-bold">
                      <span>총 세금 부담</span>
                      <span>{r.totalBurden.toLocaleString("ko-KR")}원</span>
                    </div>
                    <div className="flex justify-between text-xs text-muted-foreground pt-1">
                      <span>실수령 (세후)</span>
                      <span>{r.netIncome.toLocaleString("ko-KR")}원</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>


          <Link href="/tax/vat" className="text-sm text-blue-600 dark:text-blue-400 hover:underline block">
            부가세 상세 계산하기 →
          </Link>
        </div>
      ) : (
        <div className="flex items-center justify-center h-32 border rounded-lg bg-muted/30">
          <p className="text-muted-foreground text-sm">연간 수입을 입력하면 비교 결과가 표시됩니다</p>
        </div>
      )}

      {/* Pros/Cons table */}
      <div className="mt-10">
        <h2 className="text-lg font-semibold mb-4">유형별 장단점</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {PROS_CONS.map((item) => (
            <Card key={item.type}>
              <CardContent className="py-5">
                <p className="font-semibold text-sm mb-3">{item.type}</p>
                <div className="mb-3">
                  <p className="text-xs font-medium text-green-700 dark:text-green-300 mb-1">장점</p>
                  <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
                    {item.pros.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-xs font-medium text-red-600 dark:text-red-400 mb-1">단점</p>
                  <ul className="text-xs text-muted-foreground space-y-1 list-disc list-inside">
                    {item.cons.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

    </div>
  );
}
