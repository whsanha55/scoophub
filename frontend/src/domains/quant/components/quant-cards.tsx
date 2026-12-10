"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { Dashboard, Dist, NowRow } from "../types";
import {
  SVOL_LABEL,
  TONE_BAR,
  TONE_TEXT,
  currentCell,
  currentRecover,
  fmtNum,
  fmtPct,
  fmtProb,
  matchRow,
  prevBucket,
  pupTone,
  rangeBar,
  shortTone,
  streakLabel,
  weekBucket,
} from "../lib/format";

const TONE_BG_SOFT = {
  high: "bg-emerald-500/15",
  neutral: "bg-primary/10",
  warn: "bg-amber-500/15",
  bad: "bg-destructive/10",
};

/** 막대 끝의 라벨: 가운데 정렬이 되지만 가장자리에 가우면 카드 밖으로 삐져나오지 않게 붙인다 */
function edgeStyle(x: number): { left: string; transform: string } {
  return { left: `${x}%`, transform: x < 12 ? "none" : x > 88 ? "translateX(-100%)" : "translateX(-50%)" };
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
        <span className="absolute top-6 whitespace-nowrap text-[10px] tabular-nums text-muted-foreground" style={edgeStyle(c.x10)}>
          p10 {fmtPct(d.p10, 0)}
        </span>
        <span className="absolute top-6 whitespace-nowrap text-[10px] tabular-nums text-muted-foreground" style={edgeStyle(c.x90)}>
          p90 {fmtPct(d.p90, 0)}
        </span>
      </div>
      <div className="mt-5 text-center text-[11px] text-muted-foreground">
        {label} · 중앙값 <span className="font-medium text-foreground">{fmtPct(d.median)}</span> · n={d.n.toLocaleString()}
      </div>
    </div>
  );
}

/** 작은 확률 칸: P(+) 크게 + 중앙값·p10 */
function Tile({ label, d }: { label: string; d: Dist | null | undefined }) {
  return (
    <div className="min-w-0 rounded-lg border border-border p-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className={`text-lg font-semibold tabular-nums ${TONE_TEXT[shortTone(d?.pup)]}`}>{fmtProb(d?.pup)}</div>
      <div className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
        중앙값 {fmtPct(d?.median)} · p10 {fmtPct(d?.p10, 0)}
      </div>
    </div>
  );
}

function Chip({ k, v }: { k: string; v: string }) {
  return (
    <span className="rounded-md border border-border px-2 py-0.5 text-xs">
      <span className="text-muted-foreground">{k} </span>
      <span className="font-medium tabular-nums">{v}</span>
    </span>
  );
}

/** 종목 1개 — 단기(1일·5일·21일) 를 먼저, 중장기(200일선·3~6개월) 는 아래에 한 줄 */
export function NowCard({ row, data }: { row: NowRow; data: Dashboard }) {
  const sn = data.short?.now?.[row.ticker];
  const prevRow = matchRow(data.short?.prev?.[row.ticker], prevBucket(sn?.r1));
  const weekRow = matchRow(data.short?.week?.[row.ticker], weekBucket(sn?.mom5));
  const rec = currentRecover(data.recover[row.ticker], row.bucket);
  const cell = currentCell(row, data.cells[row.ticker]);
  const primary = sn?.cell5;
  const tone = shortTone(primary?.pup);
  const regime = row.regime === "high" ? "높음" : row.regime === "low" ? "낮음" : row.regime === "mid" ? "보통" : "-";

  return (
    <Card className="min-w-0">
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-bold">{row.ticker}</span>
          <Badge variant={sn?.above20 ? "default" : "secondary"}>20일선 {sn?.above20 ? "위" : "아래"}</Badge>
          <Badge variant="outline">1년 고가 대비 {fmtPct(row.dd)}</Badge>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Chip k="전일" v={fmtPct(sn?.r1)} />
          <Chip k="1주" v={fmtPct(sn?.mom5)} />
          <Chip k="1개월" v={fmtPct(sn?.mom21)} />
          <Chip k="연속" v={streakLabel(sn?.down_streak, sn?.up_streak)} />
          <Chip k="RSI14" v={fmtNum(sn?.rsi14, 0)} />
          <Chip k="변동성" v={`${SVOL_LABEL[sn?.svol ?? ""] ?? "-"} (${fmtProb(sn?.vol10pct)})`} />
        </div>

        <div className={`rounded-lg p-3 ${TONE_BG_SOFT[tone]}`} aria-label="단기 상태 요약">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs text-muted-foreground">같은 단기 상태였던 날 → 5일(1주) 뒤 상승 확률</span>
            <span className={`text-2xl font-semibold tabular-nums ${TONE_TEXT[tone]}`}>{fmtProb(primary?.pup)}</span>
          </div>
          {primary ? <RangeBar d={primary} label="5일(1주)" /> : <p className="text-xs text-muted-foreground">단기 상태 자료 없음</p>}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Tile label="다음 1일" d={sn?.cell1} />
          <Tile label="21일(1개월)" d={sn?.cell21} />
        </div>

        <p className="text-xs text-muted-foreground">
          전일 {prevBucket(sn?.r1) ?? "-"}였던 날 → 다음 1일{" "}
          <span className={`font-medium ${TONE_TEXT[shortTone(prevRow?.d1?.pup)]}`}>{fmtProb(prevRow?.d1?.pup)}</span> · 지난 1주{" "}
          {weekBucket(sn?.mom5) ?? "-"}였던 날 → 다음 5일{" "}
          <span className={`font-medium ${TONE_TEXT[shortTone(weekRow?.d5?.pup)]}`}>{fmtProb(weekRow?.d5?.pup)}</span>
        </p>

        <p className="border-t border-border pt-2 text-xs text-muted-foreground">
          중장기 · 200일선 {row.above200 ? "위" : "아래"} × 변동성 {regime} → 3개월{" "}
          <span className={`font-medium ${TONE_TEXT[pupTone(row.hist63?.pup)]}`}>{fmtProb(row.hist63?.pup)}</span> · 6개월{" "}
          <span className={`font-medium ${TONE_TEXT[pupTone(row.hist126?.pup)]}`}>{fmtProb(row.hist126?.pup)}</span> (n={row.hist63?.n.toLocaleString() ?? 0})
          {cell?.ci_lo != null && cell.ci_hi != null && <> · 3개월 평균 95% [{fmtPct(cell.ci_lo)}, {fmtPct(cell.ci_hi)}]</>}
          {rec && (
            <>
              {" "}
              · 낙폭 {row.bucket ?? "-"} → 6개월 내 본전{" "}
              <span className={`font-medium ${TONE_TEXT[pupTone(rec.p126)]}`}>{fmtProb(rec.p126)}</span>
            </>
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
