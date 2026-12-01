"use client";

import { decodeShareParams, formatKRW, formatWonToManwon as formatManwon } from "@/domains/calculators/lib/shared";

import { useState, useMemo, useEffect } from "react";
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import SearchableDropdown from "@/domains/calculators/components/SearchableDropdown";
import StepperInput from "@/domains/calculators/components/StepperInput";
import { EXPENSE_RATES } from "@/domains/calculators/lib/data/tax/expense-rates";
import { TAX_BRACKETS_2025 } from "@/domains/calculators/lib/data/tax/tax-brackets";
import { simulateTaxByRevenue } from "@/domains/calculators/lib/calculators/tax/simulation";
import Link from "next/link";

const industryOptions = EXPENSE_RATES.map((e) => ({
  value: e.code,
  label: e.name,
}));

const RANGE_MIN = 100;
const RANGE_MAX = 30000;

export default function SimulationPage() {
  const [industryCode, setIndustryCode] = useState("940909");
  const [dependents, setDependents] = useState(1);
  const [rangeMin, setRangeMin] = useState(1000);
  const [rangeMax, setRangeMax] = useState(15000);
  const [currentRevenue, setCurrentRevenue] = useState(5000);

  useEffect(() => {
    const p = decodeShareParams(new URLSearchParams(window.location.search));
    // 공유 링크 파라미터는 마운트 시 한 번만 URL에서 state로 복원하는 의도적 패턴이라 effect 내 setState를 허용한다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (p.industryCode) setIndustryCode(p.industryCode);
    if (p.dependents) setDependents(Number(p.dependents));
    if (p.rangeMin) setRangeMin(Number(p.rangeMin));
    if (p.rangeMax) setRangeMax(Number(p.rangeMax));
    if (p.currentRevenue) setCurrentRevenue(Number(p.currentRevenue));
  }, []);

  const industry = EXPENSE_RATES.find((e) => e.code === industryCode);

  const points = useMemo(() => {
    if (!industry) return [];
    // 구간 폭 / 50 을 100만원 단위로 반올림. (예: 1,000~15,000 → 300) 최소 100.
    const step = Math.max(100, Math.round((rangeMax - rangeMin) / 50 / 100) * 100);
    return simulateTaxByRevenue({
      industryCode,
      simpleRate: industry.simpleRate,
      standardRate: industry.standardRate,
      threshold: industry.threshold,
      dependents,
      revenueMin: rangeMin,
      revenueMax: rangeMax,
      step,
    });
  }, [industryCode, industry, dependents, rangeMin, rangeMax]);

  const currentPoint = useMemo(() => {
    if (points.length === 0) return null;
    let closest = points[0];
    for (const p of points) {
      if (Math.abs(p.revenue - currentRevenue) < Math.abs(closest.revenue - currentRevenue)) {
        closest = p;
      }
    }
    return closest;
  }, [points, currentRevenue]);

  const chartData = useMemo(
    () =>
      points.map((p) => ({
        revenue: p.revenue,
        totalTax: Math.round(p.totalTax / 10_000),
        effectiveRate: p.effectiveRate,
        refund: Math.round(p.refundOrPayment / 10_000),
      })),
    [points]
  );

  const bracketAlerts = useMemo(() => {
    if (!industry) return [];
    const alerts: string[] = [];
    for (const b of TAX_BRACKETS_2025) {
      if (b.min > 0 && b.max !== Infinity) {
        const revAtBoundary = Math.round(b.min / 10_000);
        if (revAtBoundary >= rangeMin && revAtBoundary <= rangeMax) {
          const prevRate = TAX_BRACKETS_2025.find(
            (t) => t.max === b.min
          );
          if (prevRate) {
            alerts.push(
              `과세표준 ${formatManwon(b.min)}을 넘으면 세율이 ${prevRate.rate * 100}% → ${b.rate * 100}%로 올라갑니다`
            );
          }
        }
      }
    }
    return alerts;
  }, [industry, rangeMin, rangeMax]);

  const currentBracketLabel = useMemo(() => {
    if (!currentPoint) return "";
    const bracket = TAX_BRACKETS_2025.find(
      (b) =>
        currentPoint.taxableIncome > b.min &&
        currentPoint.taxableIncome <= b.max
    );
    if (!bracket) return "";
    const minLabel = formatManwon(bracket.min);
    const maxLabel = bracket.max === Infinity ? "∞" : formatManwon(bracket.max);
    return `${bracket.rate * 100}% (${minLabel}~${maxLabel})`;
  }, [currentPoint]);

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold mb-2">
          소득 변화 시뮬레이션
        </h1>
        <p className="text-muted-foreground">
          소득이 바뀌면 세금이 얼마나 달라질까? 슬라이더를 움직여보세요.
        </p>
      </div>

      {/* Input Section */}
      <Card className="mb-6">
        <CardContent className="py-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <SearchableDropdown
              label="업종"
              options={industryOptions}
              value={industryCode}
              onChange={setIndustryCode}
              placeholder="업종 검색..."
            />
            <StepperInput
              label="부양가족 (본인 포함)"
              value={dependents}
              onChange={setDependents}
              min={1}
              max={10}
            />
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">소득 범위 (만원)</Label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={rangeMin}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v >= RANGE_MIN && v < rangeMax) setRangeMin(v);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
                <span className="text-muted-foreground">~</span>
                <input
                  type="number"
                  value={rangeMax}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v <= RANGE_MAX && v > rangeMin) setRangeMax(v);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Slider */}
      <Card className="mb-6">
        <CardContent className="py-5">
          <Label className="text-sm font-medium mb-3 block">
            현재 소득: <span className="text-lg font-bold">{currentRevenue.toLocaleString("ko-KR")}만원</span>
          </Label>
          <input
            type="range"
            min={rangeMin}
            max={rangeMax}
            step={100}
            value={currentRevenue}
            onChange={(e) => setCurrentRevenue(Number(e.target.value))}
            className="w-full h-2 bg-muted rounded-lg appearance-none cursor-pointer accent-blue-600"
          />
          <div className="flex justify-between text-xs text-muted-foreground mt-1">
            <span>{rangeMin.toLocaleString("ko-KR")}만원</span>
            <span>{rangeMax.toLocaleString("ko-KR")}만원</span>
          </div>
        </CardContent>
      </Card>

      {/* Result Cards */}
      {currentPoint && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <Card>
            <CardContent className="py-4">
              <p className="text-sm text-muted-foreground mb-1">예상 결정세액</p>
              <p className="text-xl font-bold" aria-live="polite">
                {formatManwon(currentPoint.totalTax)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4">
              <p className="text-sm text-muted-foreground mb-1">
                {currentPoint.isRefund ? "예상 환급액" : "추가 납부액"}
              </p>
              <p
                className={`text-xl font-bold ${currentPoint.isRefund ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}`}
                aria-live="polite"
              >
                {currentPoint.isRefund ? "+" : ""}
                {formatKRW(currentPoint.refundOrPayment)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="py-4">
              <p className="text-sm text-muted-foreground mb-1">실효세율 / 적용 구간</p>
              <p className="text-xl font-bold" aria-live="polite">
                {currentPoint.effectiveRate}%
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                현재 구간: {currentBracketLabel}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Chart 1: Tax Amount */}
      <Card className="mb-6">
        <CardContent className="py-5">
          <h2 className="text-lg font-semibold mb-4">소득별 결정세액</h2>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="revenue"
                tickFormatter={(v: number) => `${v.toLocaleString()}`}
                label={{ value: "소득 (만원)", position: "insideBottom", offset: -5 }}
              />
              <YAxis
                tickFormatter={(v: number) => `${v.toLocaleString()}`}
                label={{ value: "세액 (만원)", angle: -90, position: "insideLeft" }}
              />
              <Tooltip
                formatter={(v) => [`${Number(v).toLocaleString()}만원`, "결정세액"]}
                labelFormatter={(v) => `소득: ${Number(v).toLocaleString()}만원`}
              />
              <ReferenceLine x={currentRevenue} stroke="var(--chart-1)" strokeDasharray="5 5" strokeWidth={2} />
              <Line type="monotone" dataKey="totalTax" stroke="var(--chart-5)" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Chart 2: Effective Rate */}
      <Card className="mb-6">
        <CardContent className="py-5">
          <h2 className="text-lg font-semibold mb-4">소득별 실효세율</h2>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="revenue"
                tickFormatter={(v: number) => `${v.toLocaleString()}`}
                label={{ value: "소득 (만원)", position: "insideBottom", offset: -5 }}
              />
              <YAxis
                tickFormatter={(v: number) => `${v}%`}
                label={{ value: "실효세율 (%)", angle: -90, position: "insideLeft" }}
              />
              <Tooltip
                formatter={(v) => [`${v}%`, "실효세율"]}
                labelFormatter={(v) => `소득: ${Number(v).toLocaleString()}만원`}
              />
              <ReferenceLine x={currentRevenue} stroke="var(--chart-1)" strokeDasharray="5 5" strokeWidth={2} />
              <Line type="monotone" dataKey="effectiveRate" stroke="var(--chart-2)" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Chart 3: Refund/Payment */}
      <Card className="mb-6">
        <CardContent className="py-5">
          <h2 className="text-lg font-semibold mb-4">소득별 환급/납부</h2>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="revenue"
                tickFormatter={(v: number) => `${v.toLocaleString()}`}
                label={{ value: "소득 (만원)", position: "insideBottom", offset: -5 }}
              />
              <YAxis
                tickFormatter={(v: number) => `${v.toLocaleString()}`}
                label={{ value: "환급(+)/납부(-) (만원)", angle: -90, position: "insideLeft" }}
              />
              <Tooltip
                formatter={(v) => {
                  const n = Number(v);
                  return [`${n > 0 ? "+" : ""}${n.toLocaleString()}만원`, n >= 0 ? "환급" : "납부"];
                }}
                labelFormatter={(v) => `소득: ${Number(v).toLocaleString()}만원`}
              />
              <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeWidth={1} />
              <ReferenceLine x={currentRevenue} stroke="var(--chart-1)" strokeDasharray="5 5" strokeWidth={2} />
              <defs>
                <linearGradient id="refundGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22c55e" stopOpacity={0.3} />
                  <stop offset="50%" stopColor="#22c55e" stopOpacity={0} />
                  <stop offset="50%" stopColor="#ef4444" stopOpacity={0} />
                  <stop offset="100%" stopColor="#ef4444" stopOpacity={0.3} />
                </linearGradient>
              </defs>
              <Area
                type="monotone"
                dataKey="refund"
                stroke="var(--chart-5)"
                strokeWidth={2}
                fill="url(#refundGradient)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Bracket Alerts */}
      {bracketAlerts.length > 0 && (
        <Card className="mb-6 border-amber-200 bg-amber-50/50">
          <CardContent className="py-4">
            <h3 className="text-sm font-semibold mb-2">세율 구간 변동 알림</h3>
            <ul className="text-sm space-y-1">
              {bracketAlerts.map((alert, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-amber-500 mt-0.5">!</span>
                  <span>{alert}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}


      {/* CTA */}
      <div className="mt-6">
        <Link href="/calculators" className="text-sm text-blue-600 dark:text-blue-400 hover:underline">
          정확한 세금 계산하기 →
        </Link>
      </div>

    </div>
  );
}
