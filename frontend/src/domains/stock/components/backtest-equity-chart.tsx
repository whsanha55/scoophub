"use client";

import { useMemo, useState, type MouseEvent } from "react";
import { alignSeries, downsample, equityChart, fmtDate, type BacktestRun } from "../lib/backtest";

const W = 800;
const H = 320;
const MAX_POINTS = 400;

// 전략 vs 단순 보유 에쿼티 (로그 축 — 장기 복리 곡선을 격자로 비교하기 위해). SVG 직접 그리기(#261 과 같은 방식).
export function BacktestEquityChart({ run }: { run: BacktestRun }) {
  const [hover, setHover] = useState<number | null>(null);
  const chart = useMemo(() => {
    const aligned = alignSeries(run.equity, run.detail.benchmark_equity ?? []);
    const keep = Math.min(MAX_POINTS, aligned.dates.length);
    const idx = downsample(aligned.dates.map((_, i) => i), keep);
    const dates = idx.map((i) => aligned.dates[i]);
    const a = idx.map((i) => aligned.a[i]);
    const b = idx.map((i) => aligned.b[i]);
    return { dates, a, b, ...equityChart(dates, a, b, W, H) };
  }, [run]);

  if (run.equity.length < 2) {
    return <p className="text-sm text-muted-foreground">저장된 에쿼티 곡선이 없습니다.</p>;
  }

  const onMove = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    chart.points.forEach((p, i) => {
      if (Math.abs(p.x - px) < Math.abs(chart.points[best].x - px)) best = i;
    });
    setHover(best);
  };
  const h = hover != null ? chart.points[hover] : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full select-none"
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        role="img"
        aria-label={`${run.strategy_id} 전략과 단순 보유의 에쿼티 곡선 (로그 축)`}
      >
        {chart.yTicks.map((t) => (
          <g key={t.label}>
            <line x1={48} x2={W - 16} y1={t.y} y2={t.y} className="stroke-border" strokeWidth={1} />
            <text x={42} y={t.y + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
              {t.label}
            </text>
          </g>
        ))}
        {chart.xTicks.map((t) => (
          <text
            key={t.label}
            x={t.x}
            y={H - 6}
            textAnchor={t.x < 80 ? "start" : t.x > W - 90 ? "end" : "middle"}
            className="fill-muted-foreground text-[11px]"
          >
            {t.label}
          </text>
        ))}
        <path d={chart.pathB} className="stroke-muted-foreground/60" strokeWidth={1.5} fill="none" />
        <path d={chart.pathA} className="stroke-primary" strokeWidth={2} fill="none" />
        {h && (
          <g>
            <line x1={h.x} x2={h.x} y1={12} y2={H - 24} className="stroke-foreground/30" strokeWidth={1} />
            {h.a != null && <circle cx={h.x} cy={chart.yOf(h.a)} r={4} className="fill-primary" />}
            {h.b != null && <circle cx={h.x} cy={chart.yOf(h.b)} r={3} className="fill-muted-foreground" />}
          </g>
        )}
      </svg>
      {h && (
        <p className="pointer-events-none absolute top-1 right-2 rounded-md bg-background/90 px-2 py-1 text-xs border border-border">
          {fmtDate(h.date)} · 전략 {h.a != null ? `${h.a.toFixed(2)}x` : "-"} · 보유{" "}
          {h.b != null ? `${h.b.toFixed(2)}x` : "-"}
        </p>
      )}
      <p className="mt-1 flex gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-0.5 w-5 bg-primary" aria-hidden="true" /> 전략
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-0.5 w-5 bg-muted-foreground/60" aria-hidden="true" /> 단순 보유 (1/N)
        </span>
        <span>로그 축</span>
      </p>
    </div>
  );
}
