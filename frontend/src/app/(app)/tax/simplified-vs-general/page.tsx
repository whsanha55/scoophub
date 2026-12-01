"use client";

import { decodeShareParams } from "@/domains/calculators/lib/shared";

import { useState, useMemo, useEffect } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import { calculateVat, SIMPLIFIED_VAT_RATES } from "@/domains/calculators/lib/calculators/tax/vat-calc";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

// 간이과세 기준: 연 매출 1억 400만원 (2024년 기준)
const SIMPLIFIED_TAX_THRESHOLD = 10_400; // 만원

export default function SimplifiedVsGeneralTaxPage() {
  const [sales, setSales] = useState<number | undefined>();
  const [purchases, setPurchases] = useState<number | undefined>();
  const [industry, setIndustry] = useState("service");

  // 마운트 시점에 URL 공유 파라미터를 복원하는 의도적 패턴이라 effect에서 setState한다.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    if (p.sales) setSales(Number(p.sales));
    if (p.purchases) setPurchases(Number(p.purchases));
    if (p.industry) setIndustry(p.industry);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const result = useMemo(() => {
    if (!sales) return null;
    // Calculate both sides for comparison using general type (returns both generalVat and simplifiedVat)
    return calculateVat({
      type: "general",
      salesAmount: sales * 10_000,
      purchaseAmount: (purchases ?? 0) * 10_000,
      simplifiedIndustry: industry,
    });
  }, [sales, purchases, industry]);

  const simplifiedResult = useMemo(() => {
    if (!sales) return null;
    return calculateVat({
      type: "simplified",
      salesAmount: sales * 10_000,
      purchaseAmount: (purchases ?? 0) * 10_000,
      simplifiedIndustry: industry,
    });
  }, [sales, purchases, industry]);

  const isEligibleForSimplified = sales !== undefined && sales < SIMPLIFIED_TAX_THRESHOLD;
  const difference =
    result && simplifiedResult
      ? result.vatPayable - simplifiedResult.vatPayable
      : null;

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">간이과세 vs 일반과세 비교</h1>
        <p className="text-muted-foreground">간이과세자와 일반과세자의 부가세 차이를 비교합니다</p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        {/* Input */}
        <div className="w-full md:w-1/2 space-y-4">
          <NumberInput
            label="연간 매출 (만원)"
            value={sales}
            onChange={setSales}
            suffix="만원"
            placeholder="예: 8000"
          />
          <NumberInput
            label="연간 매입 (만원)"
            value={purchases}
            onChange={setPurchases}
            suffix="만원"
            placeholder="예: 2000"
          />
          <div className="space-y-1.5">
            <Label className="text-sm font-medium">업종 (간이과세 부가가치율 기준)</Label>
            <select
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
            >
              {Object.entries(SIMPLIFIED_VAT_RATES).map(([key, val]) => (
                <option key={key} value={key}>
                  {val.label} (부가가치율 {val.rate}%)
                </option>
              ))}
            </select>
          </div>

          {sales !== undefined && (
            <div
              className={`text-xs p-2 rounded border ${
                isEligibleForSimplified
                  ? "bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800 text-green-800 dark:text-green-200"
                  : "bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200"
              }`}
            >
              {isEligibleForSimplified
                ? `연 매출 ${sales.toLocaleString()}만원 → 간이과세 대상 (기준: 1억 400만원 이하)`
                : `연 매출 ${sales.toLocaleString()}만원 → 간이과세 기준 초과. 일반과세 적용`}
            </div>
          )}
        </div>

        {/* Results */}
        <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
          {result && simplifiedResult ? (
            <>
              {/* General VAT card */}
              <Card className="border-orange-200 bg-orange-50/50">
                <CardContent className="py-5">
                  <p className="text-sm font-semibold mb-3">일반과세자 부가세</p>
                  <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">매출세액 (매출 × 10%)</span>
                      <span>{result.salesTax.toLocaleString("ko-KR")}원</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">(-) 매입세액 (매입 × 10%)</span>
                      <span>{result.purchaseTax.toLocaleString("ko-KR")}원</span>
                    </div>
                    <div className="flex justify-between border-t pt-2 font-bold">
                      <span>납부 부가세</span>
                      <span>{result.vatPayable.toLocaleString("ko-KR")}원</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Simplified VAT card */}
              <Card className="border-green-200 dark:border-green-800 bg-green-50/50 dark:bg-green-950/50">
                <CardContent className="py-5">
                  <p className="text-sm font-semibold mb-3">간이과세자 부가세</p>
                  <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">매출세액 (매출 × 10%)</span>
                      <span>{simplifiedResult.salesTax.toLocaleString("ko-KR")}원</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        × 부가가치율 ({SIMPLIFIED_VAT_RATES[industry]?.rate ?? 30}%)
                      </span>
                      <span>{simplifiedResult.vatPayable.toLocaleString("ko-KR")}원</span>
                    </div>
                    <div className="flex justify-between border-t pt-2 font-bold">
                      <span>납부 부가세</span>
                      <span>{simplifiedResult.vatPayable.toLocaleString("ko-KR")}원</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Difference */}
              {difference !== null && (
                <Card>
                  <CardContent className="py-4">
                    <div className="flex justify-between items-center text-sm">
                      <span className="font-medium">부가세 차이 (일반 - 간이)</span>
                      <span
                        className={`font-bold text-base ${
                          difference > 0 ? "text-green-700 dark:text-green-300" : "text-red-600 dark:text-red-400"
                        }`}
                      >
                        {difference > 0 ? "+" : ""}
                        {difference.toLocaleString("ko-KR")}원
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">
                      {difference > 0
                        ? "간이과세가 부가세 부담이 더 적습니다."
                        : difference < 0
                        ? "일반과세가 부가세 부담이 더 적습니다 (매입 공제 효과)."
                        : "두 유형의 부가세가 동일합니다."}
                    </p>
                  </CardContent>
                </Card>
              )}

            </>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">매출액을 입력하면 결과가 표시됩니다</p>
            </div>
          )}
        </div>
      </div>

      {/* Info box */}
      <div className="mt-8 p-4 rounded-lg bg-blue-50/50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800">
        <p className="text-sm font-semibold mb-2">간이과세 vs 일반과세 핵심 차이</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-muted-foreground">
          <div>
            <p className="font-medium text-foreground mb-1">간이과세자</p>
            <ul className="space-y-1 list-disc list-inside">
              <li>연 매출 1억 400만원 이하</li>
              <li>부가세 = 매출세액 × 업종별 부가가치율</li>
              <li>매입세액 공제 불가 (단, 세금계산서 수취분 일부 공제)</li>
              <li>연 매출 4,800만원 미만 시 납부 면제</li>
            </ul>
          </div>
          <div>
            <p className="font-medium text-foreground mb-1">일반과세자</p>
            <ul className="space-y-1 list-disc list-inside">
              <li>연 매출 1억 400만원 초과 또는 선택</li>
              <li>부가세 = 매출세액 − 매입세액</li>
              <li>매입세액 전액 공제 가능</li>
              <li>세금계산서 발행 가능</li>
            </ul>
          </div>
        </div>
      </div>

    </div>
  );
}
