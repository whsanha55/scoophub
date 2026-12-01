"use client";

import { decodeShareParams } from "@/domains/calculators/lib/shared";

import { useState, useMemo, useEffect } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import BreakdownTable from "@/domains/calculators/components/BreakdownTable";
import { calculateVat, SIMPLIFIED_VAT_RATES } from "@/domains/calculators/lib/calculators/tax/vat-calc";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import Link from "next/link";

export default function VATPage() {
  const [type, setType] = useState<"general" | "simplified">("general");
  const [sales, setSales] = useState<number | undefined>();
  const [purchases, setPurchases] = useState<number | undefined>();
  const [industry, setIndustry] = useState("service");

  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    // 공유 링크 파라미터는 마운트 시 한 번만 URL에서 state로 복원하는 의도적 패턴이라 effect 내 setState를 허용한다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (p.type) setType(p.type as "general" | "simplified");
    if (p.sales) setSales(Number(p.sales));
    if (p.purchases) setPurchases(Number(p.purchases));
    if (p.industry) setIndustry(p.industry);
  }, []);

  const result = useMemo(() => {
    if (!sales) return null;
    return calculateVat({
      type,
      salesAmount: sales * 10_000,
      purchaseAmount: (purchases ?? 0) * 10_000,
      simplifiedIndustry: industry,
    });
  }, [type, sales, purchases, industry]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">부가가치세 계산기</h1>
        <p className="text-muted-foreground">일반과세자·간이과세자 부가세를 계산합니다</p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-1/2 space-y-4">
          <Tabs value={type} onValueChange={(v) => setType(v as "general" | "simplified")}>
            <TabsList className="w-full">
              <TabsTrigger value="general" className="flex-1">일반과세자</TabsTrigger>
              <TabsTrigger value="simplified" className="flex-1">간이과세자</TabsTrigger>
            </TabsList>
          </Tabs>

          <NumberInput label="매출액 (공급가액)" value={sales} onChange={setSales} suffix="만원" />
          {type === "general" && (
            <NumberInput label="매입액 (공급가액)" value={purchases} onChange={setPurchases} suffix="만원" />
          )}
          {type === "simplified" && (
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">업종</Label>
              <select
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
              >
                {Object.entries(SIMPLIFIED_VAT_RATES).map(([key, val]) => (
                  <option key={key} value={key}>{val.label} (부가가치율 {val.rate}%)</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
          {result ? (
            <>
              <Card className="border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/50">
                <CardContent className="py-6">
                  <p className="text-sm text-muted-foreground mb-1">납부 부가세</p>
                  <p className="text-3xl font-bold">{result.vatPayable.toLocaleString("ko-KR")}원</p>
                </CardContent>
              </Card>

              <BreakdownTable
                title="계산 과정"
                defaultOpen={true}
                rows={type === "general" ? [
                  { label: "매출세액 (매출 × 10%)", value: result.salesTax },
                  { label: "(-) 매입세액 (매입 × 10%)", value: result.purchaseTax },
                  { label: "= 납부세액", value: result.vatPayable, highlight: true },
                ] : [
                  { label: "매출세액 (매출 × 10%)", value: result.salesTax },
                  { label: `× 부가가치율 (${SIMPLIFIED_VAT_RATES[industry]?.rate ?? 30}%)`, value: result.vatPayable },
                  { label: "= 납부세액", value: result.vatPayable, highlight: true },
                ]}
              />

              {result.generalVat !== undefined && result.simplifiedVat !== undefined && (
                <Card>
                  <CardContent className="py-4">
                    <p className="text-sm font-semibold mb-3">일반 vs 간이 비교</p>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">일반과세자</span>
                        <span>{result.generalVat.toLocaleString()}원</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">간이과세자</span>
                        <span>{result.simplifiedVat.toLocaleString()}원</span>
                      </div>
                      <div className="flex justify-between border-t pt-2">
                        <span className="font-medium">차이</span>
                        <span className="font-bold">
                          {Math.abs(result.generalVat - result.simplifiedVat).toLocaleString()}원
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}


              <Link href="/tax/simplified-vs-general" className="text-sm text-blue-600 dark:text-blue-400 hover:underline block">
                간이과세 vs 일반과세 상세 비교 →
              </Link>
            </>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">매출액을 입력하면 결과가 표시됩니다</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
