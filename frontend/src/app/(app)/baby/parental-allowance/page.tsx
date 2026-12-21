"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { GOVERNMENT_BENEFITS } from "@/domains/calculators/lib/data/baby/government-benefits";

type ChildOrder = "first" | "second" | "thirdOrMore";
type CareType = "home" | "daycare";

function monthDiff(from: Date, to: Date): number {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
}

export default function ParentalAllowancePage() {
  const [birthDate, setBirthDate] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
  const [childOrder, setChildOrder] = useState<ChildOrder>("first");
  const [careType, setCareType] = useState<CareType>("home");

  const result = useMemo(() => {
    const birth = new Date(birthDate);
    const today = new Date();
    const ageMonths = Math.max(0, monthDiff(birth, today));
    const { age0MonthlyAmount, age1MonthlyAmount } = GOVERNMENT_BENEFITS.parentalAllowance;
    const remaining0 = Math.max(0, 12 - ageMonths);
    const remaining1 = Math.max(0, 24 - Math.max(12, ageMonths));
    const isDaycare = careType === "daycare";
    const age0Amount = isDaycare ? 0 : remaining0 * age0MonthlyAmount;
    const age1Amount = isDaycare ? 0 : remaining1 * age1MonthlyAmount;
    const totalParental = age0Amount + age1Amount;
    const firstMeetVoucher = childOrder === "first" ? GOVERNMENT_BENEFITS.firstMeetVoucher.firstChild : GOVERNMENT_BENEFITS.firstMeetVoucher.secondOrMore;
    return { ageMonths, remaining0, remaining1, age0Amount, age1Amount, totalParental, firstMeetVoucher, grandTotal: totalParental + firstMeetVoucher, isDaycare };
  }, [birthDate, childOrder, careType]);

  return (
    <div className="container mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-2">부모급여 계산기</h1>
        <p className="text-muted-foreground">자녀 출생일과 보육 형태에 따른 부모급여 수령액을 계산하세요.</p>
      </div>
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle className="text-lg">정보 입력</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <div><Label htmlFor="birthDate">자녀 출생일</Label><Input id="birthDate" type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} /></div>
            <div>
              <Label>자녀 순서</Label>
              <div className="flex gap-2 mt-1.5">
                {([["first", "첫째"], ["second", "둘째"], ["thirdOrMore", "셋째 이상"]] as const).map(([value, label]) => (
                  <button key={value} onClick={() => setChildOrder(value)} className={`px-4 py-2 rounded-md text-sm font-medium border transition-colors ${childOrder === value ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-accent border-input"}`}>{label}</button>
                ))}
              </div>
            </div>
            <div>
              <Label>보육 형태</Label>
              <div className="flex gap-2 mt-1.5">
                {([["home", "가정양육"], ["daycare", "어린이집"]] as const).map(([value, label]) => (
                  <button key={value} onClick={() => setCareType(value)} className={`px-4 py-2 rounded-md text-sm font-medium border transition-colors ${careType === value ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-accent border-input"}`}>{label}</button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-lg">부모급여 수령액</CardTitle></CardHeader>
          <CardContent>
            <div className="text-center py-4 mb-4 rounded-lg bg-primary/5">
              <p className="text-sm text-muted-foreground mb-1">예상 총 수령액</p>
              <p className="text-3xl font-bold text-primary">{result.grandTotal.toLocaleString()}만원</p>
            </div>
            {result.isDaycare && <div className="bg-tone-orange border border-tone-orange-fg/30 rounded-lg p-3 mb-4 text-sm text-tone-orange-fg">어린이집 이용 시 부모급여 대신 보육료가 지원됩니다.</div>}
            <div className="space-y-2">
              <div className="flex justify-between py-2 border-b"><div><p className="text-sm font-medium">0세 부모급여</p><p className="text-xs text-muted-foreground">월 {GOVERNMENT_BENEFITS.parentalAllowance.age0MonthlyAmount}만원 × {result.remaining0}개월</p></div><p className="text-sm font-semibold tabular-nums">{result.age0Amount.toLocaleString()}만원</p></div>
              <div className="flex justify-between py-2 border-b"><div><p className="text-sm font-medium">1세 부모급여</p><p className="text-xs text-muted-foreground">월 {GOVERNMENT_BENEFITS.parentalAllowance.age1MonthlyAmount}만원 × {result.remaining1}개월</p></div><p className="text-sm font-semibold tabular-nums">{result.age1Amount.toLocaleString()}만원</p></div>
              <div className="flex justify-between py-2"><div><p className="text-sm font-medium">첫만남이용권</p><p className="text-xs text-muted-foreground">{childOrder === "first" ? "첫째 200만원" : "둘째 이상 300만원"}</p></div><p className="text-sm font-semibold tabular-nums">{result.firstMeetVoucher.toLocaleString()}만원</p></div>
            </div>
          </CardContent>
        </Card>

        <div className="text-center"><Link href="/baby/parental-leave"><Button size="lg" variant="outline">육아휴직 급여도 계산하기</Button></Link></div>
      </div>
    </div>
  );
}
