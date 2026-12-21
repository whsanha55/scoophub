"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import NumberInput from "@/domains/calculators/components/NumberInput";
import { calculateConversion } from "@/domains/calculators/lib/calculators/rent/conversion-rate";
import { RATES } from "@/domains/calculators/lib/data/rent/rates";
import { formatNumber } from "@/domains/calculators/lib/rent-utils";

export default function ConversionRatePage() {
  const [isJeonseToWolse, setIsJeonseToWolse] = useState(true);
  const [jeonseDeposit, setJeonseDeposit] = useState<number | undefined>();
  const [wolseDeposit, setWolseDeposit] = useState<number | undefined>();
  const [monthlyRent, setMonthlyRent] = useState<number | undefined>();
  const [conversionRate, setConversionRate] = useState<number | undefined>(RATES.legalConversionRate);

  const direction = isJeonseToWolse ? "jeonse-to-wolse" : "wolse-to-jeonse";

  const result = useMemo(() => {
    if (conversionRate == null || conversionRate <= 0) return null;
    if (isJeonseToWolse) {
      if (!jeonseDeposit || wolseDeposit == null) return null;
    } else {
      if (wolseDeposit == null || !monthlyRent) return null;
    }
    return calculateConversion({
      direction,
      jeonseDeposit: jeonseDeposit ?? 0,
      wolseDeposit: wolseDeposit ?? 0,
      monthlyRent: monthlyRent ?? 0,
      conversionRate,
    });
  }, [direction, isJeonseToWolse, jeonseDeposit, wolseDeposit, monthlyRent, conversionRate]);

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">전월세 전환율 계산기</h1>
        <p className="text-muted-foreground">전세↔월세 전환 시 적정 금액, 법정 상한 초과 판정</p>
      </div>

      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">전환 조건</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium">
                  {isJeonseToWolse ? "전세 → 월세" : "월세 → 전세"}
                </Label>
                <Switch checked={isJeonseToWolse} onCheckedChange={setIsJeonseToWolse} />
              </div>

              {isJeonseToWolse ? (
                <>
                  <NumberInput label="전세보증금" value={jeonseDeposit} onChange={setJeonseDeposit} />
                  <NumberInput label="희망 월세 보증금" value={wolseDeposit} onChange={setWolseDeposit} />
                </>
              ) : (
                <>
                  <NumberInput label="월세 보증금" value={wolseDeposit} onChange={setWolseDeposit} />
                  <NumberInput label="현재 월세" value={monthlyRent} onChange={setMonthlyRent} />
                </>
              )}

              <NumberInput
                label="적용 전환율"
                value={conversionRate}
                onChange={setConversionRate}
                suffix="%"
                helpText={`법정 상한: ${RATES.legalConversionRate}% (기준금리 ${RATES.baseRate}% + 2%)`}
              />
            </CardContent>
          </Card>

          {result && (
            <div className="space-y-4">
              <div className={`rounded-lg border p-4 text-center ${
                result.exceedsLegalLimit ? "bg-tone-orange border-tone-orange-fg/30" : "bg-tone-green border-tone-green-fg/30"
              }`}>
                <p className={`text-lg font-bold ${result.exceedsLegalLimit ? "text-tone-orange-fg" : "text-tone-green-fg"}`}>
                  {result.exceedsLegalLimit ? "⚠️ 법정 상한 초과" : "✅ 적정 범위"}
                </p>
              </div>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">전환 결과</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">법정 전환율 상한</span>
                    <span>{result.legalMaxRate}%</span>
                  </div>
                  <div className="flex justify-between text-lg font-semibold pt-2 border-t">
                    <span>{isJeonseToWolse ? "적정 월세" : "필요 전세보증금"}</span>
                    <span>{formatNumber(Math.round(result.calculatedValue))}만원</span>
                  </div>
                  {result.exceedsLegalLimit && (
                    <>
                      <div className="flex justify-between text-tone-orange-fg">
                        <span>법정 기준 적정 금액</span>
                        <span>{formatNumber(Math.round(result.legalValue))}만원</span>
                      </div>
                      <div className="flex justify-between text-tone-pink-fg font-medium">
                        <span>초과분</span>
                        <span>{formatNumber(Math.round(result.excessAmount))}만원</span>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
