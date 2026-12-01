"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { GOVERNMENT_BENEFITS } from "@/domains/calculators/lib/data/baby/government-benefits";
import { SIDO_LIST, LOCAL_BENEFITS } from "@/domains/calculators/lib/data/baby/local-benefits";

const FAQ_ITEMS = [
  { question: "부모급여는 언제까지 받을 수 있나요?", answer: "부모급여는 자녀가 만 0세와 만 1세일 때 받을 수 있습니다. 0세는 월 100만원, 1세는 월 50만원이 지급됩니다." },
  { question: "아동수당은 몇 살까지 받나요?", answer: "아동수당은 만 9세 미만까지 지급됩니다. 기본 월 10만원이며, 비수도권은 추가 지급이 있을 수 있습니다." },
  { question: "첫만남이용권은 무엇인가요?", answer: "출생아에게 지급되는 바우처로, 첫째 200만원, 둘째 이상 300만원이 지급됩니다." },
  { question: "지자체 출산지원금은 어떻게 신청하나요?", answer: "거주지 주민센터 또는 정부24에서 출생신고 시 함께 신청할 수 있습니다." },
];

export default function BirthBenefitsPage() {
  const [selectedSido, setSelectedSido] = useState("서울특별시");
  const benefits = GOVERNMENT_BENEFITS;
  const filteredLocal = LOCAL_BENEFITS.filter((b) => b.sido === selectedSido);

  return (
    <div className="container mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-2">2026 출산 지원금 총정리</h1>
        <p className="text-muted-foreground">정부 지원금과 지자체별 출산축하금을 한눈에 비교하세요.</p>
      </div>
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle className="text-lg">정부 지원금 (2026년 기준)</CardTitle></CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b"><th className="text-left py-2 pr-4 font-medium">지원금</th><th className="text-left py-2 pr-4 font-medium">대상</th><th className="text-right py-2 pr-4 font-medium">금액</th><th className="text-left py-2 font-medium">수령 기간</th></tr>
                </thead>
                <tbody>
                  <tr className="border-b"><td className="py-2.5 pr-4 font-medium">부모급여</td><td className="py-2.5 pr-4 text-muted-foreground">0~1세</td><td className="py-2.5 pr-4 text-right tabular-nums">0세 월 {benefits.parentalAllowance.age0MonthlyAmount}만원<br/>1세 월 {benefits.parentalAllowance.age1MonthlyAmount}만원</td><td className="py-2.5 text-muted-foreground">최대 2년</td></tr>
                  <tr className="border-b"><td className="py-2.5 pr-4 font-medium">아동수당</td><td className="py-2.5 pr-4 text-muted-foreground">만 9세 미만</td><td className="py-2.5 pr-4 text-right tabular-nums">월 {benefits.childAllowance.baseMonthlyAmount}만원</td><td className="py-2.5 text-muted-foreground">만 9세까지</td></tr>
                  <tr><td className="py-2.5 pr-4 font-medium">첫만남이용권</td><td className="py-2.5 pr-4 text-muted-foreground">출생아</td><td className="py-2.5 pr-4 text-right tabular-nums">첫째 {benefits.firstMeetVoucher.firstChild}만원<br/>둘째+ {benefits.firstMeetVoucher.secondOrMore}만원</td><td className="py-2.5 text-muted-foreground">1회</td></tr>
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-lg">지자체별 출산 지원금 비교</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="sido-filter">시/도 선택</Label>
              <select id="sido-filter" value={selectedSido} onChange={(e) => setSelectedSido(e.target.value)} className="flex h-9 w-full max-w-xs rounded-md border border-input bg-transparent px-3 py-1 text-sm">
                {SIDO_LIST.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b"><th className="text-left py-2 pr-4 font-medium">시/군/구</th><th className="text-right py-2 pr-4 font-medium">첫째</th><th className="text-right py-2 pr-4 font-medium">둘째</th><th className="text-right py-2 font-medium">셋째 이상</th></tr></thead>
                <tbody>
                  {filteredLocal.map((b) => (
                    <tr key={b.regionCode} className="border-b last:border-0">
                      <td className="py-2 pr-4">{b.sigungu}</td>
                      <td className="py-2 pr-4 text-right tabular-nums">{b.firstChild.toLocaleString()}만원</td>
                      <td className="py-2 pr-4 text-right tabular-nums">{b.secondChild.toLocaleString()}만원</td>
                      <td className="py-2 text-right tabular-nums">{b.thirdOrMore.toLocaleString()}만원</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredLocal.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">해당 지역 데이터를 준비 중입니다.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-lg">자주 묻는 질문</CardTitle></CardHeader>
          <CardContent>
            <Accordion className="w-full">
              {FAQ_ITEMS.map((item, i) => (
                <AccordionItem key={i} value={String(i)}>
                  <AccordionTrigger className="text-sm text-left">{item.question}</AccordionTrigger>
                  <AccordionContent className="text-sm text-muted-foreground">{item.answer}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </CardContent>
        </Card>

        <div className="text-center"><Link href="/baby"><Button size="lg">내 지원금 총액 계산하기</Button></Link></div>
      </div>
    </div>
  );
}
