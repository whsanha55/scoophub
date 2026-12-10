"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { Dashboard, Dist, NowRow } from "../types";
import {
  TONE_BAR,
  TONE_TEXT,
  currentCell,
  currentRecover,
  fmtNum,
  fmtPct,
  fmtProb,
  pupTone,
  rangeBar,
} from "../lib/format";

const TONE_BG_SOFT = {
  high: "bg-emerald-500/15",
  neutral: "bg-primary/10",
  warn: "bg-amber-500/15",
  bad: "bg-destructive/10",
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium whitespace-nowrap">{value}</dd>
    </div>
  );
}

/** p10 — 중앙값 — p90 막대. 0 이 가운데(세로선), 오른쪽이 양수 */
export function RangeBar({ d, label }: { d: Dist; label: string }) {
  const c = rangeBar(d);
  if (!c || !d) return <p className="text-xs text-muted-foreground">{label} 자료 없음</p>;
  return (
    <div>
      <div className="relative h-10" role="img" aria-label={`${label} 분포: p10 ${fmtPct(d.p10)}, 중앙값 ${fmtPct(d.median)}, p90 ${fmtPct(d.p90)}`}>
        <div className="absolute top-[15px] h-1.5 rounded bg-muted" style={{ left: `${Math.min(c.x10, c.x90)}%`, width: `${Math.abs(c.x90 - c.x10)}%` }} />
        <div className="absolute top-[9px] h-3 rounded bg-primary/40" style={{ left: `${Math.min(c.x25, c.x75)}%`, width: `${Math.abs(c.x75 - c.x25)}%` }} />
        <div className="absolute top-[6px] h-3 w-1 rounded bg-foreground" style={{ left: `calc(${c.xm}% - 2px)` }} />
        <div className="absolute top-0 h-6 w-px bg-foreground/40" style={{ left: `${c.zero}%` }} />
        <span className="absolute top-6 -translate-x-1/2 text-[10px] tabular-nums text-muted-foreground" style={{ left: `${c.x10}%` }}>
          p10 {fmtPct(d.p10, 0)}
        </span>
        <span className="absolute top-6 -translate-x-1/2 text-[10px] tabular-nums text-muted-foreground" style={{ left: `${c.x90}%` }}>
          p90 {fmtPct(d.p90, 0)}
        </span>
      </div>
      <div className="mt-5 text-center text-[11px] text-muted-foreground">
        {label} · 중앙값 <span className="font-medium text-foreground">{fmtPct(d.median)}</span> · n={d.n.toLocaleString()}
      </div>
    </div>
  );
}

/** 종목 1개의 현재 상태와 "같은 상태였던 날들의 3개월 뒤 분포" */
export function NowCard({ row, data }: { row: NowRow; data: Dashboard }) {
  const tone = pupTone(row.hist63?.pup);
  const rec = currentRecover(data.recover[row.ticker], row.bucket);
  const cell = currentCell(row, data.cells[row.ticker]);
  return (
    <Card className="min-w-0">
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-bold">{row.ticker}</span>
          <Badge variant={row.above200 ? "default" : "secondary"}>200일선 {row.above200 ? "위" : "아래"}</Badge>
          <Badge variant="outline">50일선 {row.above50 ? "위" : "아래"}</Badge>
        </div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
          <Stat label="1년 고가 대비" value={fmtPct(row.dd)} />
          <Stat label="변동성 국면" value={`${row.regime === "high" ? "높음" : row.regime === "low" ? "낮음" : row.regime === "mid" ? "보통" : "-"} (${fmtProb(row.volpct)})`} />
          <Stat label="126일 수익률" value={fmtPct(row.mom126)} />
          <Stat label="RSI14" value={fmtNum(row.rsi14, 0)} />
        </dl>

        <div className={`rounded-lg p-3 ${TONE_BG_SOFT[tone]}`}>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs text-muted-foreground">같은 상태였던 날 → 3개월 뒤 상승 확률</span>
            <span className={`text-2xl font-semibold tabular-nums ${TONE_TEXT[tone]}`}>{fmtProb(row.hist63?.pup)}</span>
          </div>
          <RangeBar d={row.hist63} label="3개월" />
        </div>

        <p className="text-xs text-muted-foreground">
          6개월 뒤: P(+) <span className={`font-medium ${TONE_TEXT[pupTone(row.hist126?.pup)]}`}>{fmtProb(row.hist126?.pup)}</span> · 중앙값{" "}
          {fmtPct(row.hist126?.median)} · p10 {fmtPct(row.hist126?.p10)} (n={row.hist126?.n.toLocaleString() ?? 0})
          {cell?.ci_lo != null && cell.ci_hi != null && (
            <>
              {" "}
              · 3개월 평균 95% [{fmtPct(cell.ci_lo)}, {fmtPct(cell.ci_hi)}]
            </>
          )}
        </p>
        <p className="text-xs">
          낙폭 구간 <span className="font-medium">{row.bucket ?? "-"}</span> → 전고점 회복 확률{" "}
          {rec ? (
            <>
              <span className={`font-medium ${TONE_TEXT[pupTone(rec.p63)]}`}>3개월 {fmtProb(rec.p63)}</span> ·{" "}
              <span className={`font-medium ${TONE_TEXT[pupTone(rec.p126)]}`}>6개월 {fmtProb(rec.p126)}</span> ·{" "}
              <span className={`font-medium ${TONE_TEXT[pupTone(rec.p252)]}`}>1년 {fmtProb(rec.p252)}</span>
            </>
          ) : (
            "-"
          )}
        </p>
      </CardContent>
    </Card>
  );
}

function Meter({ label, v }: { label: string; v: number }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums">{fmtProb(v)}</span>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded bg-muted"
        role="meter"
        aria-label={`${label} ${fmtProb(v)}`}
        aria-valuenow={Math.round(v * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className={`h-full rounded ${TONE_BAR[pupTone(0.5 + v / 2)]}`} style={{ width: `${v * 100}%` }} />
      </div>
    </div>
  );
}

/** 나스닥100 종목 가운데 50일선·200일선 위 종목 비율 */
export function BreadthMeters({ sma50, sma200 }: { sma50: number; sma200: number }) {
  return (
    <Card>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <Meter label="나스닥100 · 50일선 위 종목 비율" v={sma50} />
        <Meter label="나스닥100 · 200일선 위 종목 비율" v={sma200} />
      </CardContent>
    </Card>
  );
}

type Alloc = Dashboard["alloc"];

function Metric4({ label, a, b, fmt }: { label: string; a: number; b: number; fmt: (v: number) => string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">
        {fmt(a)} <span className="text-xs font-normal text-muted-foreground">/ 보유 {fmt(b)}</span>
      </dd>
    </div>
  );
}

/** 확률 기반 배분(과거로만 추정) vs 동일가중 보유 — 표본 외 */
export function AllocCard({ alloc }: { alloc: Alloc }) {
  const sharpe = (v: number) => v.toFixed(2);
  const [weightDate, weightMap] = alloc.last_weights ?? [null, null];
  const weights = weightMap
    ? Object.entries(weightMap)
        .map(([k, v]) => `${k} ${Math.round(v * 100)}%`)
        .join(" · ")
    : "-";

  return (
    <Card>
      <CardContent className="space-y-3">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric4 label="Sharpe" a={alloc.prob.sharpe} b={alloc.ew.sharpe} fmt={sharpe} />
          <Metric4 label="CAGR" a={alloc.prob.cagr} b={alloc.ew.cagr} fmt={(v) => fmtPct(v)} />
          <Metric4 label="최대 낙폭" a={alloc.prob.mdd} b={alloc.ew.mdd} fmt={(v) => fmtPct(v)} />
          <Metric4 label="최악 12개월" a={alloc.prob.worst12} b={alloc.ew.worst12} fmt={(v) => fmtPct(v)} />
        </dl>
        <p className="text-xs text-muted-foreground">
          {alloc.start}~{alloc.end} · 매월, 직전까지의 데이터로 상태별 P(21일 상승) 추정 → 가중치. Sharpe 차이 {alloc.dsharpe >= 0 ? "+" : ""}
          {alloc.dsharpe.toFixed(3)} (95% {alloc.dci ? `[${alloc.dci[0] >= 0 ? "+" : ""}${alloc.dci[0].toFixed(3)}, ${alloc.dci[1] >= 0 ? "+" : ""}${alloc.dci[1].toFixed(3)}]` : "-"}).
        </p>
        <p className="text-xs">
          확률 보정 Brier <span className="font-medium">{alloc.brier.toFixed(4)}</span> vs 기저율 {alloc.brier_base.toFixed(4)}{" "}
          <span className="text-muted-foreground">(작을수록 좋음 — 거의 같으면 조건부 확률에 정보가 없다는 뜻)</span>
        </p>
        <p className="text-xs text-muted-foreground">최근({weightDate ?? "-"}) 확률 배분 가중치: {weights}</p>
      </CardContent>
    </Card>
  );
}

