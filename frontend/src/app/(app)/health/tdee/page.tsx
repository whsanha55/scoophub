"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { calculateTdee } from "@/domains/calculators/lib/calculators/health/tdee";
import { calculateMacros } from "@/domains/calculators/lib/calculators/health/macro";
import { ACTIVITY_LEVELS } from "@/domains/calculators/lib/data/health/activity-levels";
import { MACRO_PRESETS } from "@/domains/calculators/lib/data/health/macro-presets";
import type { Gender, ActivityLevel, MacroPreset, DietGoal } from "@/domains/calculators/lib/data/health/types";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

const GOAL_LABELS: Record<DietGoal, { label: string; desc: string; color: string }> = {
  lose_fast: { label: "빠른 감량", desc: "주 ~0.45kg 감량", color: "#EF4444" },
  lose_slow: { label: "완만 감량", desc: "주 ~0.23kg 감량", color: "#F97316" },
  maintain: { label: "유지", desc: "현재 체중 유지", color: "#22C55E" },
  gain_slow: { label: "완만 증량", desc: "주 ~0.23kg 증량", color: "#3B82F6" },
  gain_fast: { label: "빠른 증량", desc: "주 ~0.45kg 증량", color: "#8B5CF6" },
};

function MacroCard({ label, grams, kcal, percent, color }: { label: string; grams: number; kcal: number; percent: number; color: string }) {
  return (
    <div className="rounded-lg border p-3 text-center space-y-1">
      <p className="text-xs font-medium" style={{ color }}>{label} ({percent}%)</p>
      <p className="text-xl font-bold tabular-nums">{grams}g</p>
      <p className="text-xs text-muted-foreground">{kcal} kcal</p>
    </div>
  );
}

export default function TdeePage() {
  const [gender, setGender] = useState<Gender>("male");
  const [age, setAge] = useState(30);
  const [heightCm, setHeightCm] = useState(170);
  const [weightKg, setWeightKg] = useState(70);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>("moderately_active");
  const [selectedGoal, setSelectedGoal] = useState<DietGoal>("maintain");
  const [macroPreset, setMacroPreset] = useState<MacroPreset>("balanced");

  const result = useMemo(() => calculateTdee({ gender, age, heightCm, weightKg, activityLevel }), [gender, age, heightCm, weightKg, activityLevel]);
  const targetKcal = result.goalCalories[selectedGoal];
  const macros = useMemo(() => calculateMacros(targetKcal, macroPreset), [targetKcal, macroPreset]);
  const minFloor = gender === "male" ? 1500 : 1200;

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">TDEE 계산기</h1>
        <p className="text-muted-foreground">
          기초대사량(BMR)과 일일 총 에너지 소비량(TDEE)을 계산합니다. 목표별 칼로리와 매크로 영양소 분배까지.
        </p>
      </div>

      {/* Input */}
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
              <div className="flex items-center gap-2"><Input type="number" min={10} max={120} value={age} onChange={(e) => { const v = parseInt(e.target.value); if (!isNaN(v)) setAge(v); }} className="w-24" /><span className="text-sm text-muted-foreground">세</span></div>
            </div>
            <div className="space-y-2">
              <Label>키</Label>
              <div className="flex items-center gap-2"><Input type="number" value={heightCm} onChange={(e) => { const v = parseFloat(e.target.value); if (!isNaN(v)) setHeightCm(v); }} className="w-24" /><span className="text-sm text-muted-foreground">cm</span></div>
            </div>
            <div className="space-y-2">
              <Label>몸무게</Label>
              <div className="flex items-center gap-2"><Input type="number" step={0.1} value={weightKg} onChange={(e) => { const v = parseFloat(e.target.value); if (!isNaN(v)) setWeightKg(v); }} className="w-24" /><span className="text-sm text-muted-foreground">kg</span></div>
            </div>
          </div>
          <div className="space-y-2">
            <Label>활동 수준</Label>
            <Select value={activityLevel} onValueChange={(v) => setActivityLevel(v as ActivityLevel)}>
              <SelectTrigger><SelectValue>{(v) => ACTIVITY_LEVELS.find((x) => x.key === v)?.label}</SelectValue></SelectTrigger>
              <SelectContent>
                {ACTIVITY_LEVELS.map((level) => (
                  <SelectItem key={level.key} value={level.key}>{level.label} ({level.description})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* BMR Result */}
      <Card>
        <CardHeader><CardTitle>기초대사량 (BMR)</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-lg bg-muted/50 p-4 space-y-1">
              <p className="text-sm text-muted-foreground">Mifflin-St Jeor (추천)</p>
              <p className="text-3xl font-bold tabular-nums">{result.bmr.mifflinStJeor.toLocaleString()} <span className="text-sm font-normal text-muted-foreground">kcal/일</span></p>
            </div>
            <div className="rounded-lg bg-muted/50 p-4 space-y-1">
              <p className="text-sm text-muted-foreground">Harris-Benedict</p>
              <p className="text-3xl font-bold tabular-nums">{result.bmr.harrisBenedict.toLocaleString()} <span className="text-sm font-normal text-muted-foreground">kcal/일</span></p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* TDEE Result */}
      <Card>
        <CardHeader><CardTitle>일일 총 에너지 소비량 (TDEE)</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="text-center py-4">
            <p className="text-5xl font-bold tabular-nums">{result.tdee.toLocaleString()}</p>
            <p className="text-sm text-muted-foreground mt-1">kcal/일</p>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>활동 수준</TableHead>
                <TableHead>설명</TableHead>
                <TableHead className="text-right">TDEE (kcal)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ACTIVITY_LEVELS.map((level) => (
                <TableRow key={level.key} className={level.key === activityLevel ? "bg-primary/10 font-medium" : ""}>
                  <TableCell>{level.label}</TableCell>
                  <TableCell className="text-muted-foreground">{level.description}</TableCell>
                  <TableCell className="text-right tabular-nums">{result.tdeeByActivity[level.key].toLocaleString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Goal Calories */}
      <Card>
        <CardHeader><CardTitle>목표별 칼로리</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {(Object.entries(GOAL_LABELS) as [DietGoal, typeof GOAL_LABELS[DietGoal]][]).map(([key, info]) => {
              const cal = result.goalCalories[key];
              const isSelected = key === selectedGoal;
              return (
                <button
                  key={key}
                  onClick={() => setSelectedGoal(key)}
                  className={`rounded-lg border p-3 text-center transition-colors ${
                    isSelected ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-muted/50"
                  }`}
                >
                  <p className="text-xs font-medium" style={{ color: info.color }}>{info.label}</p>
                  <p className="text-lg font-bold tabular-nums">{cal.toLocaleString()}</p>
                  <p className="text-[10px] text-muted-foreground">{info.desc}</p>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Macro Distribution */}
      <Card>
        <CardHeader><CardTitle>매크로 영양소 분배</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            목표 칼로리 <strong>{targetKcal.toLocaleString()} kcal</strong> 기준
          </p>
          <Tabs value={macroPreset} onValueChange={(v) => setMacroPreset(v as MacroPreset)}>
            <TabsList className="grid grid-cols-4 w-full">
              {MACRO_PRESETS.map((p) => (<TabsTrigger key={p.key} value={p.key} className="text-xs">{p.label}</TabsTrigger>))}
            </TabsList>
            {MACRO_PRESETS.map((p) => (<TabsContent key={p.key} value={p.key}><p className="text-xs text-muted-foreground">{p.description}</p></TabsContent>))}
          </Tabs>

          <div className="grid grid-cols-3 gap-4">
            <MacroCard label="탄수화물" grams={macros.carbGrams} kcal={macros.carbKcal} percent={MACRO_PRESETS.find((p) => p.key === macroPreset)?.carbPercent ?? 50} color="#3B82F6" />
            <MacroCard label="단백질" grams={macros.proteinGrams} kcal={macros.proteinKcal} percent={MACRO_PRESETS.find((p) => p.key === macroPreset)?.proteinPercent ?? 25} color="#22C55E" />
            <MacroCard label="지방" grams={macros.fatGrams} kcal={macros.fatKcal} percent={MACRO_PRESETS.find((p) => p.key === macroPreset)?.fatPercent ?? 25} color="#F97316" />
          </div>

          <div className="flex h-4 rounded-full overflow-hidden">
            <div style={{ width: `${MACRO_PRESETS.find((p) => p.key === macroPreset)?.carbPercent ?? 50}%`, backgroundColor: "#3B82F6" }} />
            <div style={{ width: `${MACRO_PRESETS.find((p) => p.key === macroPreset)?.proteinPercent ?? 25}%`, backgroundColor: "#22C55E" }} />
            <div style={{ width: `${MACRO_PRESETS.find((p) => p.key === macroPreset)?.fatPercent ?? 25}%`, backgroundColor: "#F97316" }} />
          </div>
        </CardContent>
      </Card>

      {/* CTA */}
      <div className="flex justify-center">
        <Link href="/health/body-fat" className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-primary-foreground font-medium hover:bg-primary/90 transition-colors">
          체지방률도 확인하기
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <p className="text-xs text-muted-foreground">
        본 계산기의 결과는 참고용이며, 의학적 진단이나 치료를 대체하지 않습니다.
      </p>
    </div>
  );
}
