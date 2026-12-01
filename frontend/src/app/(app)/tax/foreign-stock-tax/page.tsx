"use client";

import { useState, useMemo } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import BreakdownTable from "@/domains/calculators/components/BreakdownTable";
import { calculateStockTax, StockTaxInput } from "@/domains/calculators/lib/calculators/tax/stock-tax-calc";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";

interface TradeRow {
  name: string;
  buyAmount: number | undefined;
  sellAmount: number | undefined;
  fees: number | undefined;
}

const emptyTrade = (): TradeRow => ({
  name: "",
  buyAmount: undefined,
  sellAmount: undefined,
  fees: undefined,
});

const MAX_TRADES = 10;

export default function StockTaxPage() {
  const [trades, setTrades] = useState<TradeRow[]>([emptyTrade()]);

  const updateTrade = (index: number, field: keyof TradeRow, value: string | number | undefined) => {
    setTrades((prev) =>
      prev.map((t, i) => (i === index ? { ...t, [field]: value } : t)),
    );
  };

  const addTrade = () => {
    if (trades.length < MAX_TRADES) {
      setTrades((prev) => [...prev, emptyTrade()]);
    }
  };

  const removeTrade = (index: number) => {
    if (trades.length > 1) {
      setTrades((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const hasValidTrade = trades.some(
    (t) => t.buyAmount !== undefined && t.sellAmount !== undefined,
  );

  const result = useMemo(() => {
    if (!hasValidTrade) return null;

    const input: StockTaxInput = {
      trades: trades
        .filter((t) => t.buyAmount !== undefined && t.sellAmount !== undefined)
        .map((t) => ({
          name: t.name || `종목 ${trades.indexOf(t) + 1}`,
          buyAmount: (t.buyAmount ?? 0) * 10_000,
          sellAmount: (t.sellAmount ?? 0) * 10_000,
          fees: (t.fees ?? 0) * 10_000,
        })),
    };

    return calculateStockTax(input);
  }, [trades, hasValidTrade]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">해외주식 양도소득세 계산기</h1>
        <p className="text-muted-foreground">
          해외주식 매매 내역을 입력하면 양도소득세를 자동 계산합니다. 손익통산, 250만원 기본공제 반영.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-1/2 space-y-4">
          {trades.map((trade, i) => (
            <Card key={i}>
              <CardContent className="py-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">종목 {i + 1}</p>
                  {trades.length > 1 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeTrade(i)}
                      className="text-red-500 hover:text-red-600 h-7 px-2 text-xs"
                    >
                      삭제
                    </Button>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">종목명</label>
                  <input
                    type="text"
                    value={trade.name}
                    onChange={(e) => updateTrade(i, "name", e.target.value)}
                    placeholder="예: AAPL"
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  />
                </div>
                <NumberInput
                  label="매수금액 (원화 환산)"
                  value={trade.buyAmount}
                  onChange={(v) => updateTrade(i, "buyAmount", v)}
                  suffix="만원"
                />
                <NumberInput
                  label="매도금액 (원화 환산)"
                  value={trade.sellAmount}
                  onChange={(v) => updateTrade(i, "sellAmount", v)}
                  suffix="만원"
                />
                <NumberInput
                  label="수수료"
                  value={trade.fees}
                  onChange={(v) => updateTrade(i, "fees", v)}
                  suffix="만원"
                  helpText="매매 수수료 + 환전 비용 등"
                />
              </CardContent>
            </Card>
          ))}

          {trades.length < MAX_TRADES && (
            <Button variant="outline" className="w-full" onClick={addTrade}>
              + 종목 추가
            </Button>
          )}
        </div>

        <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
          {result ? (
            <>
              {/* Total tax hero */}
              <Card className="border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/50">
                <CardContent className="py-6">
                  <p className="text-sm text-muted-foreground mb-1">총 납부세액</p>
                  <p className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                    {result.totalTax.toLocaleString("ko-KR")}원
                  </p>
                  <p className="text-sm text-muted-foreground mt-2">
                    실효세율 {result.effectiveRate}%
                    {result.totalGain > 0 && (
                      <span> (양도차익 {result.totalGain.toLocaleString("ko-KR")}원)</span>
                    )}
                  </p>
                </CardContent>
              </Card>

              {/* Per-stock gains */}
              <Card>
                <CardContent className="py-4">
                  <p className="text-sm font-semibold mb-3">종목별 손익</p>
                  <div className="space-y-2 text-sm">
                    {result.trades.map((t, i) => (
                      <div key={i} className="flex justify-between">
                        <span className="text-muted-foreground">{t.name}</span>
                        <span
                          className={
                            t.gain >= 0
                              ? "font-medium text-green-600 dark:text-green-400"
                              : "font-medium text-red-500"
                          }
                        >
                          {t.gain >= 0 ? "+" : ""}
                          {t.gain.toLocaleString("ko-KR")}원
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between border-t pt-2">
                      <span className="font-medium">손익통산 합계</span>
                      <span
                        className={`font-bold ${result.totalGain >= 0 ? "text-green-600 dark:text-green-400" : "text-red-500 dark:text-red-400"}`}
                      >
                        {result.totalGain >= 0 ? "+" : ""}
                        {result.totalGain.toLocaleString("ko-KR")}원
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Tax breakdown */}
              <BreakdownTable
                title="세금 계산 상세"
                defaultOpen={true}
                rows={[
                  { label: "합산 양도차익", value: result.totalGain },
                  { label: "기본공제 (250만원)", value: -result.basicDeduction },
                  { label: "= 과세표준", value: result.taxBase, highlight: true },
                  { label: "양도소득세 (20%)", value: result.capitalGainsTax },
                  { label: "지방소득세 (2%)", value: result.localTax },
                  { label: "= 총 납부세액", value: result.totalTax, highlight: true },
                ]}
              />


              <Link href="/tax/income-tax" className="text-sm text-blue-600 dark:text-blue-400 hover:underline block mt-4">
                종합소득세도 계산해보세요 →
              </Link>
            </>
          ) : (
            <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
              <p className="text-muted-foreground text-sm">매수·매도 금액을 입력하면 세금이 표시됩니다</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
