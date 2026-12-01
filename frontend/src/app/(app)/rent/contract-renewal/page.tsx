"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import NumberInput from "@/domains/calculators/components/NumberInput";
import { calculateContractRenewal } from "@/domains/calculators/lib/calculators/rent/contract-renewal";
import { formatNumber, formatManwon } from "@/domains/calculators/lib/rent-utils";

export default function ContractRenewalPage() {
  const [currentType, setCurrentType] = useState<"jeonse" | "wolse" | "semi">("jeonse");
  const [currentDeposit, setCurrentDeposit] = useState<number | undefined>();
  const [currentRent, setCurrentRent] = useState<number | undefined>(0);
  const [requestedDeposit, setRequestedDeposit] = useState<number | undefined>();
  const [requestedRent, setRequestedRent] = useState<number | undefined>(0);

  const showRent = currentType !== "jeonse";

  const result = useMemo(() => {
    if (!currentDeposit || currentDeposit <= 0) return null;
    if (requestedDeposit == null) return null;
    return calculateContractRenewal({
      currentType,
      currentDeposit,
      currentRent: currentRent ?? 0,
      requestedDeposit,
      requestedRent: requestedRent ?? 0,
    });
  }, [currentType, currentDeposit, currentRent, requestedDeposit, requestedRent]);

  const hasExcess = result && (result.depositExceeds || result.rentExceeds || result.convertedExceeds);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">임대차 계약갱신 계산기</h1>
        <p className="text-muted-foreground">계약갱신청구권 5% 상한 초과 판정</p>
      </div>

      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">현재 계약</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium">계약 유형</Label>
                  <Select value={currentType} onValueChange={(v) => setCurrentType(v as "jeonse" | "wolse" | "semi")}>
                    <SelectTrigger><SelectValue>{(v) => ({ jeonse: "전세", wolse: "월세", semi: "반전세" } as Record<string, string>)[v]}</SelectValue></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="jeonse">전세</SelectItem>
                      <SelectItem value="wolse">월세</SelectItem>
                      <SelectItem value="semi">반전세</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <NumberInput label="현재 보증금" value={currentDeposit} onChange={setCurrentDeposit} />
                {showRent && <NumberInput label="현재 월세" value={currentRent} onChange={setCurrentRent} />}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">임대인 요구 조건</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <NumberInput label="요구 보증금" value={requestedDeposit} onChange={setRequestedDeposit} />
                {showRent && <NumberInput label="요구 월세" value={requestedRent} onChange={setRequestedRent} />}
              </CardContent>
            </Card>
          </div>

          {result && (
            <div className="space-y-4">
              <div className={`rounded-lg border p-4 text-center ${hasExcess ? "bg-red-50 dark:bg-red-950 border-red-200" : "bg-emerald-50 dark:bg-emerald-950 border-emerald-200"}`}>
                <p className={`text-xl font-bold ${hasExcess ? "text-red-700" : "text-emerald-700"}`}>
                  {hasExcess ? "5% 상한 초과" : "적정 범위 (5% 이내)"}
                </p>
                {hasExcess && result.savingsFromRenewal > 0 && (
                  <p className="text-sm text-red-600 mt-1">갱신청구권 행사 시 2년간 {formatManwon(result.savingsFromRenewal)} 절약 가능</p>
                )}
              </div>

              <Card>
                <CardHeader className="pb-3"><CardTitle className="text-base">보증금 판정</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">현재 보증금</span><span>{formatManwon(currentDeposit!)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">5% 상한 (최대)</span><span>{formatManwon(result.maxDeposit)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">요구 보증금</span><span>{formatManwon(requestedDeposit!)}</span></div>
                  <div className={`border-t pt-2 flex justify-between font-medium ${result.depositExceeds ? "text-red-600" : "text-emerald-600"}`}>
                    <span>{result.depositExceeds ? "초과분" : "판정"}</span>
                    <span>{result.depositExceeds ? `${formatManwon(result.depositExcess)} 초과` : "적정"}</span>
                  </div>
                </CardContent>
              </Card>

              {showRent && (
                <Card>
                  <CardHeader className="pb-3"><CardTitle className="text-base">월세 판정</CardTitle></CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <div className="flex justify-between"><span className="text-muted-foreground">현재 월세</span><span>{formatNumber(currentRent ?? 0)}만원</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">5% 상한 (최대)</span><span>{formatNumber(result.maxRent)}만원</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">요구 월세</span><span>{formatNumber(requestedRent ?? 0)}만원</span></div>
                    <div className={`border-t pt-2 flex justify-between font-medium ${result.rentExceeds ? "text-red-600" : "text-emerald-600"}`}>
                      <span>{result.rentExceeds ? "초과분" : "판정"}</span>
                      <span>{result.rentExceeds ? `${formatNumber(result.rentExcess)}만원 초과` : "적정"}</span>
                    </div>
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader className="pb-3"><CardTitle className="text-base">환산보증금 판정</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">현재 환산보증금</span><span>{formatManwon(result.currentConverted)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">요구 환산보증금</span><span>{formatManwon(result.requestedConverted)}</span></div>
                  <div className={`border-t pt-2 flex justify-between font-medium ${result.convertedExceeds ? "text-red-600" : "text-emerald-600"}`}>
                    <span>{result.convertedExceeds ? "초과분" : "판정"}</span>
                    <span>{result.convertedExceeds ? `${formatManwon(result.convertedExcess)} 초과` : "적정"}</span>
                  </div>
                  <p className="text-xs text-muted-foreground pt-2">보증금과 월세를 동시에 변경할 때, 환산보증금 기준으로 5% 초과 여부를 판단합니다.</p>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
