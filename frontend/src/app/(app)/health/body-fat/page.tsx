"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { calculateBodyFatBmi, calculateBodyFatNavy } from "@/domains/calculators/lib/calculators/health/body-fat";
import { getBodyFatLabel, BODY_FAT_RANGES_MALE, BODY_FAT_RANGES_FEMALE } from "@/domains/calculators/lib/data/health/body-fat-ranges";
import type { Gender, BodyFatCategory } from "@/domains/calculators/lib/data/health/types";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

function BodyFatResultCard({ title, result, method, compact }: {
  title: string;
  result: { bodyFatPercent: number; category: string; fatMassKg: number; leanMassKg: number };
  method: string;
  compact?: boolean;
}) {
  const label = getBodyFatLabel(result.category as BodyFatCategory);
  return (
    <Card>
      <CardContent className={compact ? "pt-4 space-y-2" : "pt-6 space-y-4"}>
        <p className="text-sm font-medium">{title}</p>
        <div className={compact ? "text-center" : "text-center py-2"}>
          <p className={`font-bold tabular-nums ${compact ? "text-3xl" : "text-5xl"}`}>{result.bodyFatPercent.toFixed(1)}%</p>
          <Badge variant="secondary" className="mt-1">{label}</Badge>
        </div>
        <p className="text-xs text-muted-foreground text-center">{method}</p>
      </CardContent>
    </Card>
  );
}

function BodyFatGuide({ category }: { category: string }) {
  const guides: Record<string, string[]> = {
    essential: ["체지방률이 매우 낮습니다. 필수 지방 수준입니다.", "호르몬 불균형, 면역력 저하를 초래할 수 있습니다."],
    athlete: ["운동선수 수준의 체지방률입니다.", "현재 수준을 유지하되 과도한 체지방 감량은 주의하세요."],
    fitness: ["피트니스 수준의 건강한 체지방률입니다.", "규칙적인 운동과 균형 잡힌 식단을 유지하세요."],
    average: ["표준 범위의 체지방률입니다.", "운동을 통해 체지방을 줄이고 근육량을 늘려보세요."],
    obese: ["체지방률이 높습니다. 체계적인 건강 관리가 필요합니다.", "유산소·근력 운동 병행 및 전문가 상담을 권합니다."],
  };
  const tips = guides[category] ?? guides.average;
  return (
    <ul className="space-y-1">
      {tips.map((tip, i) => (
        <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
          <span className="text-primary shrink-0">•</span>{tip}
        </li>
      ))}
    </ul>
  );
}

export default function BodyFatPage() {
  const [gender, setGender] = useState<Gender>("male");
  const [age, setAge] = useState(30);
  const [heightCm, setHeightCm] = useState(170);
  const [weightKg, setWeightKg] = useState(70);
  const [neckCm, setNeckCm] = useState(37);
  const [waistCm, setWaistCm] = useState(80);
  const [hipCm, setHipCm] = useState(95);

  const bmiResult = useMemo(() => calculateBodyFatBmi({ gender, age, heightCm, weightKg }), [gender, age, heightCm, weightKg]);
  const navyResult = useMemo(
    () => calculateBodyFatNavy({ gender, heightCm, neckCm, waistCm, hipCm: gender === "female" ? hipCm : undefined }, weightKg),
    [gender, heightCm, weightKg, neckCm, waistCm, hipCm]
  );

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">체지방률 계산기</h1>
        <p className="text-muted-foreground">
          체지방률을 BMI 기반(간편)과 미 해군 방식(정밀) 두 가지로 추정합니다.
        </p>
      </div>

      <Tabs defaultValue="simple">
        <TabsList className="grid grid-cols-2 w-full max-w-xs">
          <TabsTrigger value="simple">간편 계산</TabsTrigger>
          <TabsTrigger value="precise">정밀 계산</TabsTrigger>
        </TabsList>

        <TabsContent value="simple" className="space-y-6 mt-6">
          <Card>
            <CardHeader><CardTitle className="text-lg">기본 정보 입력</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>성별</Label>
                <RadioGroup value={gender} onValueChange={(v) => setGender(v as Gender)} className="flex gap-4">
                  <div className="flex items-center space-x-2"><RadioGroupItem value="male" id="male" /><Label htmlFor="male" className="cursor-pointer">남성</Label></div>
                  <div className="flex items-center space-x-2"><RadioGroupItem value="female" id="female" /><Label htmlFor="female" className="cursor-pointer">여성</Label></div>
                </RadioGroup>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>나이</Label>
                  <div className="flex items-center gap-2"><Input type="number" value={age} onChange={(e) => { const v = parseInt(e.target.value); if (!isNaN(v)) setAge(v); }} className="w-24" /><span className="text-sm text-muted-foreground">세</span></div>
                </div>
                <div className="space-y-2">
                  <Label>키</Label>
                  <div className="flex items-center gap-2"><Input type="number" value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value))} className="w-24" /><span className="text-sm text-muted-foreground">cm</span></div>
                </div>
                <div className="space-y-2">
                  <Label>몸무게</Label>
                  <div className="flex items-center gap-2"><Input type="number" step={0.1} value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} className="w-24" /><span className="text-sm text-muted-foreground">kg</span></div>
                </div>
              </div>
            </CardContent>
          </Card>

          <BodyFatResultCard title="체지방률 (BMI 기반)" result={bmiResult} method="Deurenberg 공식 (BMI 기반 추정)" />
        </TabsContent>

        <TabsContent value="precise" className="space-y-6 mt-6">
          <Card>
            <CardHeader><CardTitle className="text-lg">기본 정보 입력</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>성별</Label>
                <RadioGroup value={gender} onValueChange={(v) => setGender(v as Gender)} className="flex gap-4">
                  <div className="flex items-center space-x-2"><RadioGroupItem value="male" id="m2" /><Label htmlFor="m2" className="cursor-pointer">남성</Label></div>
                  <div className="flex items-center space-x-2"><RadioGroupItem value="female" id="f2" /><Label htmlFor="f2" className="cursor-pointer">여성</Label></div>
                </RadioGroup>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>나이</Label>
                  <div className="flex items-center gap-2"><Input type="number" value={age} onChange={(e) => setAge(Number(e.target.value))} className="w-24" /><span className="text-sm text-muted-foreground">세</span></div>
                </div>
                <div className="space-y-2">
                  <Label>키</Label>
                  <div className="flex items-center gap-2"><Input type="number" value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value))} className="w-24" /><span className="text-sm text-muted-foreground">cm</span></div>
                </div>
                <div className="space-y-2">
                  <Label>몸무게</Label>
                  <div className="flex items-center gap-2"><Input type="number" step={0.1} value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} className="w-24" /><span className="text-sm text-muted-foreground">kg</span></div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-lg">신체 둘레 측정값</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>목둘레 (cm)</Label>
                  <Input type="number" step={0.1} value={neckCm} onChange={(e) => setNeckCm(Number(e.target.value))} />
                </div>
                <div className="space-y-2">
                  <Label>허리둘레 (cm)</Label>
                  <Input type="number" step={0.1} value={waistCm} onChange={(e) => setWaistCm(Number(e.target.value))} />
                </div>
                {gender === "female" && (
                  <div className="space-y-2">
                    <Label>엉덩이둘레 (cm)</Label>
                    <Input type="number" step={0.1} value={hipCm} onChange={(e) => setHipCm(Number(e.target.value))} />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <BodyFatResultCard title="BMI 기반" result={bmiResult} method="Deurenberg 공식" compact />
            {navyResult ? (
              <BodyFatResultCard title="미 해군 방식" result={navyResult} method="Hodgdon-Beckett 공식" compact />
            ) : (
              <Card>
                <CardContent className="pt-6 text-center text-muted-foreground">
                  <p className="text-sm">허리둘레가 목둘레보다 커야 합니다.</p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Body Composition */}
      <Card>
        <CardHeader><CardTitle>체성분 분석</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-lg bg-muted/50 p-4 text-center">
              <p className="text-sm text-muted-foreground">체지방량</p>
              <p className="text-2xl font-bold tabular-nums">{bmiResult.fatMassKg} kg</p>
              <p className="text-xs text-muted-foreground">{bmiResult.bodyFatPercent}%</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-4 text-center">
              <p className="text-sm text-muted-foreground">제지방량</p>
              <p className="text-2xl font-bold tabular-nums">{bmiResult.leanMassKg} kg</p>
              <p className="text-xs text-muted-foreground">{(100 - bmiResult.bodyFatPercent).toFixed(1)}%</p>
            </div>
          </div>
          <div className="flex h-6 rounded-full overflow-hidden">
            <div className="h-full bg-orange-400" style={{ width: `${bmiResult.bodyFatPercent}%` }} />
            <div className="h-full bg-blue-400" style={{ width: `${100 - bmiResult.bodyFatPercent}%` }} />
          </div>
          <div className="flex text-xs text-muted-foreground gap-4">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-orange-400" /> 체지방</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-400" /> 제지방</span>
          </div>
        </CardContent>
      </Card>

      {/* Standards */}
      <Card>
        <CardHeader><CardTitle>체지방률 판정 기준</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <h4 className="font-medium mb-2">남성</h4>
              <Table>
                <TableHeader><TableRow><TableHead>범위</TableHead><TableHead>판정</TableHead></TableRow></TableHeader>
                <TableBody>
                  {BODY_FAT_RANGES_MALE.map((r) => (
                    <TableRow key={r.category} className={gender === "male" && bmiResult.bodyFatPercent >= r.min && bmiResult.bodyFatPercent < r.max ? "bg-primary/10 font-medium" : ""}>
                      <TableCell>{r.max >= 100 ? `${r.min}%+` : `${r.min}~${r.max}%`}</TableCell>
                      <TableCell>{r.label}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div>
              <h4 className="font-medium mb-2">여성</h4>
              <Table>
                <TableHeader><TableRow><TableHead>범위</TableHead><TableHead>판정</TableHead></TableRow></TableHeader>
                <TableBody>
                  {BODY_FAT_RANGES_FEMALE.map((r) => (
                    <TableRow key={r.category} className={gender === "female" && bmiResult.bodyFatPercent >= r.min && bmiResult.bodyFatPercent < r.max ? "bg-primary/10 font-medium" : ""}>
                      <TableCell>{r.max >= 100 ? `${r.min}%+` : `${r.min}~${r.max}%`}</TableCell>
                      <TableCell>{r.label}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Health Guide */}
      <Card>
        <CardHeader><CardTitle>건강 가이드</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <BodyFatGuide category={bmiResult.category} />
        </CardContent>
      </Card>

      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/health/bmi" className="inline-flex items-center gap-2 rounded-lg border px-6 py-3 font-medium hover:bg-muted/50 transition-colors">
          BMI도 확인하기 <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <p className="text-xs text-muted-foreground">
        본 계산기의 결과는 참고용이며, 의학적 진단이나 치료를 대체하지 않습니다.
      </p>
    </div>
  );
}
