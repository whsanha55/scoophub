"use client";

import { decodeShareParams } from "@/domains/calculators/lib/shared";

import { useState, useMemo, useEffect } from "react";
import NumberInput from "@/domains/calculators/components/NumberInput";
import StepperInput from "@/domains/calculators/components/StepperInput";
import BreakdownTable from "@/domains/calculators/components/BreakdownTable";
import { calculateInheritanceTax } from "@/domains/calculators/lib/calculators/tax/inheritance-tax-calc";
import { calculateGiftTax } from "@/domains/calculators/lib/calculators/tax/gift-tax-calc";
import { DonorRelation, DONOR_RELATION_LABELS } from "@/domains/calculators/lib/data/tax/inheritance-gift-tax";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Link from "next/link";

export default function InheritanceGiftTaxPage() {
  // Inheritance tab state
  const [totalAssets, setTotalAssets] = useState<number | undefined>();
  const [debts, setDebts] = useState<number | undefined>(0);
  const [funeralCosts, setFuneralCosts] = useState<number | undefined>(0);
  const [hasSpouse, setHasSpouse] = useState(true);
  const [spouseInheritance, setSpouseInheritance] = useState<number | undefined>();
  const [numChildren, setNumChildren] = useState(2);
  const [useItemizedDeduction, setUseItemizedDeduction] = useState(false);
  const [inheritanceGenSkip, setInheritanceGenSkip] = useState(false);
  const [inheritanceMinorOver20B, setInheritanceMinorOver20B] = useState(false);

  // Gift tab state
  const [giftAmount, setGiftAmount] = useState<number | undefined>();
  const [relation, setRelation] = useState<DonorRelation>("adultChild");
  const [isMarriage, setIsMarriage] = useState(false);
  const [isBirth, setIsBirth] = useState(false);
  const [previousGifts, setPreviousGifts] = useState<number | undefined>(0);
  const [giftGenSkip, setGiftGenSkip] = useState(false);
  const [giftMinorOver20B, setGiftMinorOver20B] = useState(false);

  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    // 공유 링크 파라미터는 마운트 시 한 번만 URL에서 state로 복원하는 의도적 패턴이라 effect 내 setState를 허용한다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (p.totalAssets) setTotalAssets(Number(p.totalAssets));
    if (p.debts) setDebts(Number(p.debts));
    if (p.funeralCosts) setFuneralCosts(Number(p.funeralCosts));
    if (p.hasSpouse) setHasSpouse(p.hasSpouse === "true");
    if (p.spouseInheritance) setSpouseInheritance(Number(p.spouseInheritance));
    if (p.numChildren) setNumChildren(Number(p.numChildren));
    if (p.useItemizedDeduction) setUseItemizedDeduction(p.useItemizedDeduction === "true");
    if (p.inheritanceGenSkip) setInheritanceGenSkip(p.inheritanceGenSkip === "true");
    if (p.inheritanceMinorOver20B) setInheritanceMinorOver20B(p.inheritanceMinorOver20B === "true");
    if (p.giftAmount) setGiftAmount(Number(p.giftAmount));
    if (p.relation) setRelation(p.relation as DonorRelation);
    if (p.isMarriage) setIsMarriage(p.isMarriage === "true");
    if (p.isBirth) setIsBirth(p.isBirth === "true");
    if (p.previousGifts) setPreviousGifts(Number(p.previousGifts));
    if (p.giftGenSkip) setGiftGenSkip(p.giftGenSkip === "true");
    if (p.giftMinorOver20B) setGiftMinorOver20B(p.giftMinorOver20B === "true");
  }, []);

  const inheritanceResult = useMemo(() => {
    if (!totalAssets) return null;
    return calculateInheritanceTax({
      totalAssets: totalAssets * 10_000,
      debts: (debts ?? 0) * 10_000,
      funeralCosts: (funeralCosts ?? 0) * 10_000,
      hasSpouse,
      spouseInheritance: (spouseInheritance ?? 0) * 10_000,
      numChildren,
      useItemizedDeduction,
      isGenerationSkipping: inheritanceGenSkip,
      isMinorOver20B: inheritanceMinorOver20B,
    });
  }, [totalAssets, debts, funeralCosts, hasSpouse, spouseInheritance, numChildren, useItemizedDeduction, inheritanceGenSkip, inheritanceMinorOver20B]);

  const giftResult = useMemo(() => {
    if (!giftAmount) return null;
    return calculateGiftTax({
      giftAmount: giftAmount * 10_000,
      relation,
      isMarriage,
      isBirth,
      previousGifts: (previousGifts ?? 0) * 10_000,
      isGenerationSkipping: giftGenSkip,
      isMinorOver20B: giftMinorOver20B,
    });
  }, [giftAmount, relation, isMarriage, isBirth, previousGifts, giftGenSkip, giftMinorOver20B]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">상속세 / 증여세 계산기</h1>
        <p className="text-muted-foreground">
          상속세와 증여세를 간편하게 계산합니다. 2025년 현행법 기준 세율과 공제를 적용합니다.
        </p>
      </div>

      <Tabs defaultValue="inheritance" className="w-full">
        <TabsList className="w-full mb-4">
          <TabsTrigger value="inheritance" className="flex-1">상속세</TabsTrigger>
          <TabsTrigger value="gift" className="flex-1">증여세</TabsTrigger>
        </TabsList>

        {/* Inheritance Tax Tab */}
        <TabsContent value="inheritance">
          <div className="flex flex-col md:flex-row gap-6">
            <div className="w-full md:w-1/2 space-y-4">
              <NumberInput label="총 상속재산" value={totalAssets} onChange={setTotalAssets} suffix="만원" />
              <NumberInput label="채무" value={debts} onChange={setDebts} suffix="만원" />
              <NumberInput label="장례비용" value={funeralCosts} onChange={setFuneralCosts} suffix="만원" helpText="최대 1,500만원 인정" />

              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={hasSpouse}
                    onChange={(e) => setHasSpouse(e.target.checked)}
                    className="rounded border-input"
                  />
                  배우자 있음
                </label>
              </div>

              {hasSpouse && (
                <NumberInput label="배우자 상속액" value={spouseInheritance} onChange={setSpouseInheritance} suffix="만원" helpText="배우자공제: 최소 5억, 최대 30억" />
              )}

              <StepperInput label="자녀 수" value={numChildren} onChange={setNumChildren} min={0} max={10} />

              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={useItemizedDeduction}
                    onChange={(e) => setUseItemizedDeduction(e.target.checked)}
                    className="rounded border-input"
                  />
                  항목별 공제 사용 (기본: 일괄공제 5억)
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={inheritanceGenSkip}
                    onChange={(e) => setInheritanceGenSkip(e.target.checked)}
                    className="rounded border-input"
                  />
                  세대생략 상속 (할증 30%)
                </label>
              </div>

              {inheritanceGenSkip && (
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={inheritanceMinorOver20B}
                      onChange={(e) => setInheritanceMinorOver20B(e.target.checked)}
                      className="rounded border-input"
                    />
                    미성년 + 20억 초과 (할증 40%)
                  </label>
                </div>
              )}
            </div>

            <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
              {inheritanceResult ? (
                <>
                  <Card className="border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/50">
                    <CardContent className="py-6">
                      <p className="text-sm text-muted-foreground mb-1">상속세 납부세액</p>
                      <p className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                        {inheritanceResult.finalTax.toLocaleString("ko-KR")}원
                      </p>
                      <p className="text-sm text-muted-foreground mt-2">
                        실효세율 {inheritanceResult.effectiveRate}%
                      </p>
                    </CardContent>
                  </Card>

                  <BreakdownTable
                    title="공제 상세"
                    defaultOpen={true}
                    rows={[
                      { label: "총 상속재산", value: inheritanceResult.grossEstate },
                      { label: "(-) 채무 + 장례비용", value: inheritanceResult.deductions },
                      { label: "= 과세가액", value: inheritanceResult.taxableAmount, highlight: true },
                      { label: "(-) 공제합계", value: inheritanceResult.totalDeduction },
                      { label: "= 과세표준", value: inheritanceResult.taxBase, highlight: true },
                    ]}
                  />

                  <BreakdownTable
                    title="세액 상세"
                    defaultOpen={true}
                    rows={[
                      { label: "산출세액", value: inheritanceResult.calculatedTax },
                      ...(inheritanceResult.generationSkippingSurcharge > 0
                        ? [{ label: "(+) 세대생략 할증", value: inheritanceResult.generationSkippingSurcharge }]
                        : []),
                      { label: "(-) 신고세액공제 (3%)", value: inheritanceResult.filingDeduction },
                      { label: "= 납부세액", value: inheritanceResult.finalTax, highlight: true },
                    ]}
                  />

                </>
              ) : (
                <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
                  <p className="text-muted-foreground text-sm">총 상속재산을 입력하면 세액이 표시됩니다</p>
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {/* Gift Tax Tab */}
        <TabsContent value="gift">
          <div className="flex flex-col md:flex-row gap-6">
            <div className="w-full md:w-1/2 space-y-4">
              <NumberInput label="증여재산 가액" value={giftAmount} onChange={setGiftAmount} suffix="만원" />

              <div className="space-y-1.5">
                <label className="text-sm font-medium">증여자와의 관계</label>
                <select
                  value={relation}
                  onChange={(e) => setRelation(e.target.value as DonorRelation)}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {(Object.keys(DONOR_RELATION_LABELS) as DonorRelation[]).map((key) => (
                    <option key={key} value={key}>
                      {DONOR_RELATION_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <NumberInput label="10년 내 동일인 기증여 합계" value={previousGifts} onChange={setPreviousGifts} suffix="만원" helpText="동일인으로부터 10년간 받은 증여 합산" />

              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={isMarriage}
                    onChange={(e) => {
                      setIsMarriage(e.target.checked);
                      if (e.target.checked) setIsBirth(false);
                    }}
                    className="rounded border-input"
                  />
                  혼인증여 추가공제 (1억)
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={isBirth}
                    onChange={(e) => {
                      setIsBirth(e.target.checked);
                      if (e.target.checked) setIsMarriage(false);
                    }}
                    className="rounded border-input"
                  />
                  출산증여 추가공제 (1억)
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={giftGenSkip}
                    onChange={(e) => setGiftGenSkip(e.target.checked)}
                    className="rounded border-input"
                  />
                  세대생략 증여 (할증 30%)
                </label>
              </div>

              {giftGenSkip && (
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={giftMinorOver20B}
                      onChange={(e) => setGiftMinorOver20B(e.target.checked)}
                      className="rounded border-input"
                    />
                    미성년 + 20억 초과 (할증 40%)
                  </label>
                </div>
              )}
            </div>

            <div className="w-full md:w-1/2 space-y-4" aria-live="polite">
              {giftResult ? (
                <>
                  <Card className="border-purple-200 bg-purple-50/50">
                    <CardContent className="py-6">
                      <p className="text-sm text-muted-foreground mb-1">증여세 납부세액</p>
                      <p className="text-3xl font-bold text-purple-600">
                        {giftResult.finalTax.toLocaleString("ko-KR")}원
                      </p>
                      <p className="text-sm text-muted-foreground mt-2">
                        실효세율 {giftResult.effectiveRate}%
                      </p>
                    </CardContent>
                  </Card>

                  <BreakdownTable
                    title="공제 상세"
                    defaultOpen={true}
                    rows={[
                      { label: "증여재산 가액", value: giftResult.giftAmount },
                      ...(giftResult.previousGifts > 0
                        ? [{ label: "(+) 10년 내 기증여", value: giftResult.previousGifts }]
                        : []),
                      { label: "= 합산 과세가액", value: giftResult.totalGiftable, highlight: true },
                      { label: "(-) 증여재산공제", value: giftResult.deduction },
                      ...(giftResult.marriageBirthDeduction > 0
                        ? [{ label: "(-) 혼인/출산 추가공제", value: giftResult.marriageBirthDeduction }]
                        : []),
                      { label: "= 과세표준", value: giftResult.taxBase, highlight: true },
                    ]}
                  />

                  <BreakdownTable
                    title="세액 상세"
                    defaultOpen={true}
                    rows={[
                      { label: "산출세액", value: giftResult.calculatedTax },
                      ...(giftResult.generationSkippingSurcharge > 0
                        ? [{ label: "(+) 세대생략 할증", value: giftResult.generationSkippingSurcharge }]
                        : []),
                      { label: "(-) 신고세액공제 (3%)", value: giftResult.filingDeduction },
                      { label: "= 납부세액", value: giftResult.finalTax, highlight: true },
                    ]}
                  />

                </>
              ) : (
                <div className="flex items-center justify-center h-48 border rounded-lg bg-muted/30">
                  <p className="text-muted-foreground text-sm">증여재산 가액을 입력하면 세액이 표시됩니다</p>
                </div>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>


      <div className="mt-4 flex flex-wrap gap-3">
        <Link href="/tax/income-tax" className="text-sm text-blue-600 dark:text-blue-400 hover:underline">
          종합소득세 계산기 →
        </Link>
        <Link href="/tax/severance-pay" className="text-sm text-blue-600 dark:text-blue-400 hover:underline">
          퇴직금 세금 계산기 →
        </Link>
      </div>
    </div>
  );
}
