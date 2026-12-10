"use client";

import { Card, CardContent } from "@/components/ui/card";
import type { DailyReport, ReportTicker } from "../types";
import { fmtPrice, fmtPct, fmtProb, verdictOf } from "../lib/format";

function Tile({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "target" | "stop" }) {
  return (
    <div className="min-w-0 rounded-lg border border-border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`break-keep text-xl font-semibold tabular-nums ${tone === "target" ? "text-emerald-600 dark:text-emerald-400" : tone === "stop" ? "text-destructive" : ""}`}>
        {value}
      </div>
      <div className="break-keep text-xs text-muted-foreground">{sub}</div>
    </div>
  );
}

function ReportBody({ ticker, r }: { ticker: string; r: ReportTicker }) {
  const v = verdictOf(r.score);
  const tg = r.target;
  const f63 = tg?.reach?.["63"] ?? null;
  return (
    <CardContent className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-lg font-bold">{ticker}</span>
        <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${v.cls}`}>{r.verdict}</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          가격 기준 {r.score}/4 · {r.as_of.slice(5).replace("-", "/")} 마감 {fmtPrice(r.close)} · {r.range_label ?? "-"}
        </span>
      </div>

      <ul className="grid gap-1 text-sm sm:grid-cols-2">
        {r.checks.map((c) => (
          <li key={c.name} className={c.ok ? "" : "text-muted-foreground"}>
            <span className={c.ok ? "font-semibold text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}>{c.ok ? "✓" : "✗"}</span> {c.name}
            {c.ok && <span className="font-medium"> · {c.value}</span>}
          </li>
        ))}
      </ul>

      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        {r.reasons.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>

      {tg ? (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            <Tile label="목표가" value={fmtPrice(tg.target)} sub={`${fmtPct(tg.target_pct)} · 같은 상태의 ${tg.label} 뒤 중앙값`} tone="target" />
            <Tile label="손절가" value={fmtPrice(tg.stop)} sub={`${fmtPct(tg.stop_pct)} · 한 달 경로 최저점의 하위 10%`} tone="stop" />
            <Tile label={`기대 시점 · 손익비 ${tg.rr.toFixed(1)}`} value={r.timing.split(" — ")[0]} sub={r.timing.includes(" — ") ? r.timing.split(" — ")[1] : "절반에 못 미침"} />
          </div>
          <p className="text-xs text-muted-foreground">
            목표가 도달 누적 확률: {r.reach_text}
            {f63 && (
              <>
                {" "}
                · 3개월 안에서 목표에 먼저 <span className="font-medium text-foreground">{fmtProb(f63.target_first)}</span> · 손절에 먼저{" "}
                <span className="font-medium text-foreground">{fmtProb(f63.stop_first)}</span> · 둘 다 안 닿음 {fmtProb(1 - f63.target_first - f63.stop_first)}
              </>
            )}
          </p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">같은 상태 표본이 부족해 목표가·손절가를 계산할 수 없습니다.</p>
      )}

      <p className="text-sm">
        <span className="font-semibold">한 줄:</span> {r.conclusion}
      </p>
      <p className="text-xs text-muted-foreground">4개 시간축 신호: {r.signals_line || "-"}</p>
    </CardContent>
  );
}

/** 일일 리포트 — 저평가 여부·근거 / 목표가 / 손절가 / 기대 시점. QQQ·SOXX */
export function ReportCards({ report }: { report: DailyReport }) {
  return (
    <section aria-label="오늘 리포트" className="grid gap-4 xl:grid-cols-2">
      {Object.entries(report.tickers).map(([t, r]) => (
        <Card key={t} className="min-w-0" data-testid={`report-${t}`}>
          <ReportBody ticker={t} r={r} />
        </Card>
      ))}
    </section>
  );
}
