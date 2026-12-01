"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  ReferenceLine,
} from "recharts";
import { TAX_BRACKETS_2025 } from "@/domains/calculators/lib/data/tax/tax-brackets";

interface TaxBracketChartProps {
  taxableIncome: number;
}

// 세율 구간(저→고): green → red 온도 팔레트, var(--chart-n) 참조.
const COLORS = [
  "var(--chart-1)",
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-5)",
];

function formatAmount(value: number): string {
  if (value >= 100_000_000) return `${value / 100_000_000}억`;
  if (value >= 10_000) return `${(value / 10_000).toLocaleString()}만`;
  return value.toLocaleString();
}

export default function TaxBracketChart({ taxableIncome }: TaxBracketChartProps) {
  const data = TAX_BRACKETS_2025.map((bracket, i) => ({
    name: `${(bracket.rate * 100).toFixed(0)}%`,
    range: `${formatAmount(bracket.min)}~${bracket.max === Infinity ? "∞" : formatAmount(bracket.max)}`,
    rate: bracket.rate * 100,
    isActive: taxableIncome > bracket.min,
    index: i,
  }));

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">과세표준 구간별 세율</p>
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 10, right: 10 }}>
            <XAxis type="number" domain={[0, 50]} tickFormatter={(v) => `${v}%`} fontSize={11} />
            <YAxis
              type="category"
              dataKey="range"
              width={80}
              fontSize={10}
              tick={{ fill: "var(--muted-foreground)" }}
            />
            <Tooltip
              formatter={(value) => [`${value}%`, "세율"]}
              labelFormatter={(label) => `구간: ${label}`}
            />
            <Bar dataKey="rate" radius={[0, 4, 4, 0]}>
              {data.map((entry) => (
                <Cell
                  key={entry.index}
                  fill={entry.isActive ? COLORS[entry.index] : "var(--muted)"}
                  opacity={entry.isActive ? 1 : 0.5}
                />
              ))}
            </Bar>
            {taxableIncome > 0 && (
              <ReferenceLine x={0} stroke="transparent" />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-muted-foreground">
        과세표준: {taxableIncome.toLocaleString("ko-KR")}원
        {taxableIncome > 0 && (() => {
          const bracket = TAX_BRACKETS_2025.find(
            (b) => taxableIncome > b.min && taxableIncome <= b.max
          );
          return bracket ? ` → ${(bracket.rate * 100).toFixed(0)}% 구간` : "";
        })()}
      </p>
    </div>
  );
}
