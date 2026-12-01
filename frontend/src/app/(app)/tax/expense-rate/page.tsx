"use client";

import { useState, useMemo } from "react";
import { EXPENSE_RATES } from "@/domains/calculators/lib/data/tax/expense-rates";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";

export default function ExpenseRatioGuidePage() {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return EXPENSE_RATES;
    return EXPENSE_RATES.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.code.includes(q)
    );
  }, [query]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">업종별 경비율 가이드</h1>
        <p className="text-muted-foreground">내 업종의 단순경비율·기준경비율을 확인하세요</p>
      </div>

      {/* Explanation */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <Card className="border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/50">
          <CardContent className="py-4">
            <p className="text-sm font-semibold mb-1">단순경비율</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              수입금액이 업종별 기준금액 미만인 소규모 사업자에게 적용됩니다.
              경비를 실제 증빙 없이 수입의 일정 비율로 인정하므로 세금 신고가 간편합니다.
              비율이 높을수록 공제되는 경비가 많아 세금 부담이 줄어듭니다.
            </p>
          </CardContent>
        </Card>
        <Card className="border-orange-200 bg-orange-50/50">
          <CardContent className="py-4">
            <p className="text-sm font-semibold mb-1">기준경비율</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              수입금액이 업종별 기준금액 이상인 사업자에게 적용됩니다.
              주요 경비(매입, 임차료, 인건비)는 반드시 증빙을 갖춰야 하며,
              나머지 경비만 기준경비율로 인정됩니다.
              단순경비율보다 비율이 낮아 실제 경비 증빙이 중요합니다.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <div className="mb-4">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="업종 검색 (예: 개발자, 배달, 유튜버)"
          className="flex h-9 w-full max-w-sm rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted/50 text-left">
              <th className="px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">업종코드</th>
              <th className="px-4 py-3 font-medium text-muted-foreground">업종명</th>
              <th className="px-4 py-3 font-medium text-muted-foreground text-right whitespace-nowrap">단순경비율</th>
              <th className="px-4 py-3 font-medium text-muted-foreground text-right whitespace-nowrap">기준경비율</th>
              <th className="px-4 py-3 font-medium text-muted-foreground text-right whitespace-nowrap">단순↔기준 전환 기준</th>
            </tr>
          </thead>
          <tbody aria-live="polite">
            {filtered.length > 0 ? (
              filtered.map((e, i) => (
                <tr
                  key={e.code}
                  className={`border-t ${i % 2 === 0 ? "bg-background" : "bg-muted/20"} hover:bg-muted/40 transition-colors`}
                >
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{e.code}</td>
                  <td className="px-4 py-3 font-medium">{e.name}</td>
                  <td className="px-4 py-3 text-right">
                    <span className="font-semibold text-blue-700 dark:text-blue-300">{e.simpleRate}%</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="font-semibold text-orange-700">{e.standardRate}%</span>
                  </td>
                  <td className="px-4 py-3 text-right text-muted-foreground whitespace-nowrap">
                    {(e.threshold / 10_000).toLocaleString("ko-KR")}만원
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  검색 결과가 없습니다
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-muted-foreground mt-2">
        * 2024 귀속 기준. 2025 귀속 경비율은 2026년 4월 국세청 고시 예정입니다.
      </p>

      {/* CTA */}
      <div className="mt-6">
        <Link href="/calculators" className="text-sm text-blue-600 dark:text-blue-400 hover:underline">
          내 업종 경비율로 바로 계산하기 →
        </Link>
      </div>

    </div>
  );
}
