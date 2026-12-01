"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { calculateLeaveResult } from "@/domains/calculators/lib/calculators/baby/calculate-leave";

export default function ParentalLeavePage() {
  const [salary, setSalary] = useState(300);
  const [duration, setDuration] = useState(12);
  const [spouseLeave, setSpouseLeave] = useState(false);
  const [spouseSalary, setSpouseSalary] = useState(300);
  const [spouseDuration, setSpouseDuration] = useState(6);
  const [childAge, setChildAge] = useState(0);

  const result = useMemo(() => calculateLeaveResult({ salary, leaveDuration: duration, spouseLeave, spouseSalary, spouseLeaveDuration: spouseDuration, childAgeMonths: childAge }), [salary, duration, spouseLeave, spouseSalary, spouseDuration, childAge]);

  const selfStandardTotal = result.selfStandard.reduce((a, b) => a + b, 0);
  const selfSixPlusSixTotal = result.selfSixPlusSix.reduce((a, b) => a + b, 0);

  return (
    <div className="container mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-2">육아휴직 급여 계산기</h1>
        <p className="text-muted-foreground">통상임금을 입력하면 육아휴직 급여를 계산합니다. 6+6 부모육아휴직제 비교도 확인하세요.</p>
      </div>
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle className="text-lg">정보 입력</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="salary">통상임금 (본인, 만원)</Label><Input id="salary" type="number" value={salary} onChange={(e) => setSalary(Math.max(1, Math.min(9999, Number(e.target.value))))} min={1} max={9999} /></div>
              <div><Label htmlFor="duration">육아휴직 기간</Label><select id="duration" value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm">{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}개월</option>)}</select></div>
            </div>
            <div>
              <Label>배우자 육아휴직</Label>
              <div className="flex gap-2 mt-1.5">
                {([false, true] as const).map((v) => (<button key={String(v)} onClick={() => setSpouseLeave(v)} className={`px-4 py-2 rounded-md text-sm font-medium border transition-colors ${spouseLeave === v ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-accent border-input"}`}>{v ? "사용" : "미사용"}</button>))}
              </div>
            </div>
            {spouseLeave && (
              <div className="grid grid-cols-2 gap-3">
                <div><Label htmlFor="spouseSalary">통상임금 (배우자, 만원)</Label><Input id="spouseSalary" type="number" value={spouseSalary} onChange={(e) => setSpouseSalary(Math.max(1, Math.min(9999, Number(e.target.value))))} min={1} max={9999} /></div>
                <div><Label htmlFor="spouseDuration">배우자 휴직 기간</Label><select id="spouseDuration" value={spouseDuration} onChange={(e) => setSpouseDuration(Number(e.target.value))} className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm">{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}개월</option>)}</select></div>
              </div>
            )}
            <div><Label htmlFor="childAge">자녀 나이</Label><select id="childAge" value={childAge} onChange={(e) => setChildAge(Number(e.target.value))} className="flex h-9 w-full max-w-xs rounded-md border border-input bg-transparent px-3 py-1 text-sm">{Array.from({ length: 9 }, (_, i) => <option key={i} value={i * 12}>만 {i}세</option>)}</select></div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-lg">육아휴직 급여 결과</CardTitle></CardHeader>
          <CardContent>
            <div className="text-center py-4 mb-4 rounded-lg bg-primary/5">
              <p className="text-sm text-muted-foreground mb-1">본인 총 수령액</p>
              <p className="text-3xl font-bold text-primary">{(result.isEligibleForSixPlusSix ? selfSixPlusSixTotal : selfStandardTotal).toLocaleString()}만원</p>
              {result.isEligibleForSixPlusSix && <p className="text-sm text-green-600 dark:text-green-400 mt-1">6+6 적용 시 +{(selfSixPlusSixTotal - selfStandardTotal).toLocaleString()}만원 추가</p>}
            </div>

            {result.isEligibleForSixPlusSix && (
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="p-3 rounded-lg border bg-muted/30 text-center"><p className="text-xs text-muted-foreground mb-1">일반 급여</p><p className="text-lg font-semibold tabular-nums">{selfStandardTotal.toLocaleString()}만원</p></div>
                <div className="p-3 rounded-lg border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-950 text-center"><p className="text-xs text-green-700 dark:text-green-300 mb-1">6+6 적용</p><p className="text-lg font-semibold text-green-700 dark:text-green-300 tabular-nums">{selfSixPlusSixTotal.toLocaleString()}만원</p></div>
              </div>
            )}

            {!result.isEligibleForSixPlusSix && spouseLeave && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4 text-sm text-amber-800">6+6 부모육아휴직제는 자녀 18개월 이내 + 부모 모두 휴직 시 적용됩니다.</div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b"><th className="text-left py-2 font-medium">월</th><th className="text-right py-2 font-medium">일반</th>{result.isEligibleForSixPlusSix && <th className="text-right py-2 font-medium">6+6</th>}</tr></thead>
                <tbody>
                  {result.selfStandard.map((std, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className="py-1.5">{i + 1}개월차</td>
                      <td className="py-1.5 text-right tabular-nums">{std.toLocaleString()}만원</td>
                      {result.isEligibleForSixPlusSix && <td className="py-1.5 text-right tabular-nums text-green-700 dark:text-green-300">{result.selfSixPlusSix[i].toLocaleString()}만원</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <div className="text-center"><Link href="/baby"><Button size="lg" variant="outline">종합 지원금 계산하기</Button></Link></div>
      </div>
    </div>
  );
}
