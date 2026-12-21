"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { calculateBmi, generateWeightTable } from "@/domains/calculators/lib/calculators/health/bmi";
import { getBmiRangeInfoKR, BMI_RANGES_KR } from "@/domains/calculators/lib/data/health/bmi-ranges";
import type { Gender } from "@/domains/calculators/lib/data/health/types";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

const GAUGE_MIN = 12;
const GAUGE_MAX = 42;

function BmiGauge({ bmi }: { bmi: number }) {
  const clampedBmi = Math.max(GAUGE_MIN, Math.min(GAUGE_MAX, bmi));
  const percent = ((clampedBmi - GAUGE_MIN) / (GAUGE_MAX - GAUGE_MIN)) * 100;

  return (
    <div className="w-full space-y-1">
      <div className="relative h-6 rounded-full overflow-hidden flex">
        {BMI_RANGES_KR.map((range) => {
          const start = Math.max(range.min, GAUGE_MIN);
          const end = Math.min(range.max, GAUGE_MAX);
          const width = ((end - start) / (GAUGE_MAX - GAUGE_MIN)) * 100;
          if (width <= 0) return null;
          return (
            <div key={range.category} className="h-full" style={{ width: `${width}%`, backgroundColor: range.color }} />
          );
        })}
        <div className="absolute top-0 h-full w-0.5 bg-foreground" style={{ left: `${percent}%`, transform: "translateX(-50%)" }}>
          <div className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs font-bold">
            {bmi.toFixed(1)}
          </div>
        </div>
      </div>
      <div className="relative h-4 text-[10px] text-muted-foreground">
        {[18.5, 23, 25, 30, 35].map((b) => {
          const p = ((b - GAUGE_MIN) / (GAUGE_MAX - GAUGE_MIN)) * 100;
          return <span key={b} className="absolute -translate-x-1/2" style={{ left: `${p}%` }}>{b}</span>;
        })}
      </div>
    </div>
  );
}

function BmiHealthGuide({ category }: { category: string }) {
  const guides: Record<string, { title: string; tips: string[] }> = {
    underweight: { title: "저체중 관리 가이드", tips: ["영양가 높은 식단으로 칼로리 섭취를 늘리세요.", "단백질이 풍부한 음식을 충분히 섭취하세요.", "근력 운동으로 건강한 체중 증가를 도모하세요."] },
    normal: { title: "건강 유지 가이드", tips: ["현재 건강한 체중을 유지하고 있습니다.", "규칙적인 유산소 + 근력 운동을 병행하세요.", "균형 잡힌 식단과 충분한 수면을 유지하세요."] },
    overweight: { title: "비만전단계 관리 가이드", tips: ["체중이 조금 높은 편입니다. 생활습관 개선으로 관리해보세요.", "하루 250~500kcal 정도 줄이는 식단 조절을 시작하세요.", "주 3회 이상 30분 이상의 유산소 운동을 시작하세요."] },
    obese1: { title: "1단계 비만 관리 가이드", tips: ["체중 감량이 건강에 도움이 됩니다.", "TDEE 기반으로 하루 500kcal 정도의 칼로리 적자를 만드세요.", "한 달에 2~4kg 감량이 건강한 속도입니다."] },
    obese2: { title: "2단계 비만 관리 가이드", tips: ["전문 의료진과 상담하여 체중 관리 계획을 세우는 것을 권합니다.", "고혈압, 당뇨 등 합병증 검사를 받으세요."] },
    obese3: { title: "고도비만 관리 가이드", tips: ["즉시 전문 의료진의 도움을 받으시기 바랍니다.", "비만 전문 클리닉에서 종합적인 건강 평가를 받으세요."] },
  };
  const guide = guides[category] ?? guides.normal;
  return (
    <div>
      <h3 className="font-medium mb-2">{guide.title}</h3>
      <ul className="space-y-1">
        {guide.tips.map((tip, i) => (
          <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
            <span className="text-primary shrink-0">•</span>{tip}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function BmiPage() {
  const [gender, setGender] = useState<Gender>("male");
  const [age, setAge] = useState(30);
  const [heightCm, setHeightCm] = useState(170);
  const [weightKg, setWeightKg] = useState(70);

  const result = useMemo(() => calculateBmi({ gender, age, heightCm, weightKg }), [gender, age, heightCm, weightKg]);
  const rangeInfo = useMemo(() => getBmiRangeInfoKR(result.bmi), [result.bmi]);
  const weightTable = useMemo(() => generateWeightTable({ gender, age, heightCm, weightKg }), [gender, age, heightCm, weightKg]);

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">BMI 계산기</h1>
        <p className="text-muted-foreground">
          체질량지수(BMI)를 계산하고 대한비만학회 한국 기준으로 비만도를 판정합니다.
        </p>
      </div>

      {/* Input */}
      <Card>
        <CardHeader><CardTitle className="text-lg">기본 정보 입력</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>성별</Label>
            <RadioGroup value={gender} onValueChange={(v) => setGender(v as Gender)} className="flex gap-4">
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="male" id="male" /><Label htmlFor="male" className="cursor-pointer">남성</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="female" id="female" /><Label htmlFor="female" className="cursor-pointer">여성</Label>
              </div>
            </RadioGroup>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>나이</Label>
              <div className="flex items-center gap-2">
                <Input type="number" min={10} max={120} value={age} onChange={(e) => { const v = parseInt(e.target.value); if (!isNaN(v)) setAge(Math.min(120, Math.max(10, v))); }} className="w-24" />
                <span className="text-sm text-muted-foreground">세</span>
              </div>
            </div>
            <div className="space-y-2">
              <Label>키</Label>
              <div className="flex items-center gap-2">
                <Input type="number" min={100} max={250} value={heightCm} onChange={(e) => { const v = parseFloat(e.target.value); if (!isNaN(v)) setHeightCm(v); }} className="w-24" />
                <span className="text-sm text-muted-foreground">cm</span>
              </div>
            </div>
            <div className="space-y-2">
              <Label>몸무게</Label>
              <div className="flex items-center gap-2">
                <Input type="number" min={20} max={300} step={0.1} value={weightKg} onChange={(e) => { const v = parseFloat(e.target.value); if (!isNaN(v)) setWeightKg(v); }} className="w-24" />
                <span className="text-sm text-muted-foreground">kg</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* BMI Result */}
      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="text-center space-y-2">
            <p className="text-sm text-muted-foreground">당신의 BMI</p>
            <p className="text-5xl font-bold tabular-nums">{result.bmi.toFixed(1)}</p>
            <Badge className="text-sm px-3 py-1" style={{ backgroundColor: rangeInfo.color, color: "#fff" }}>
              {rangeInfo.label}
            </Badge>
            <p className="text-sm text-muted-foreground">{rangeInfo.healthRisk}</p>
          </div>
          <div className="pt-4">
            <BmiGauge bmi={result.bmi} />
          </div>
        </CardContent>
      </Card>

      {/* Standard Weight */}
      <Card>
        <CardHeader><CardTitle>표준체중</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-lg bg-muted/50 p-4 space-y-1">
              <p className="text-sm text-muted-foreground">BMI 22 기준</p>
              <p className="text-2xl font-bold">{result.standardWeightBmi22.toFixed(1)} kg</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-4 space-y-1">
              <p className="text-sm text-muted-foreground">Broca 변법</p>
              <p className="text-2xl font-bold">{result.standardWeightBroca.toFixed(1)} kg</p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            현재 체중과의 차이 (BMI 22 기준):{" "}
            <span className={result.weightDiff > 0 ? "text-tone-orange-fg font-medium" : "text-tone-green-fg font-medium"}>
              {result.weightDiff > 0 ? "+" : ""}{result.weightDiff.toFixed(1)} kg
            </span>
          </p>
        </CardContent>
      </Card>

      {/* Weight Change Table */}
      <Card>
        <CardHeader><CardTitle>체중 변화에 따른 BMI</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>체중 (kg)</TableHead>
                <TableHead>BMI</TableHead>
                <TableHead>판정</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {weightTable.map((row) => (
                <TableRow key={row.weight} className={row.weight === weightKg ? "bg-primary/10 font-medium" : ""}>
                  <TableCell>{row.weight}</TableCell>
                  <TableCell>{row.bmi.toFixed(1)}</TableCell>
                  <TableCell>{row.categoryKR}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Health Guide */}
      <Card>
        <CardHeader><CardTitle>건강 가이드</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <BmiHealthGuide category={rangeInfo.category} />
          <div className="rounded-lg bg-muted/50 p-4">
            <p className="text-sm font-medium mb-1">BMI의 한계</p>
            <p className="text-sm text-muted-foreground">
              BMI는 키와 체중만으로 계산하므로 근육량, 체지방 분포 등을 반영하지 못합니다.
              종합적인 건강 평가를 위해 체지방률, 허리둘레 등을 함께 확인하세요.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* CTA */}
      <div className="flex justify-center">
        <Link href="/health/tdee" className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-primary-foreground font-medium hover:bg-primary/90 transition-colors">
          TDEE 계산으로 다이어트 칼로리 확인하기
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <p className="text-xs text-muted-foreground">
        본 계산기의 결과는 참고용이며, 의학적 진단이나 치료를 대체하지 않습니다.
      </p>
    </div>
  );
}
