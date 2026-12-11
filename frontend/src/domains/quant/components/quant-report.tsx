"use client";

import { Card, CardContent } from "@/components/ui/card";
import type { DailyReport, ReportTicker } from "../types";
import type { Horizon } from "../types";
import { TONE_TEXT, fmtPrice, fmtPct, fmtProb, longTone, verdictOf } from "../lib/format";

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

function HorizonBox({ h, mark, tone, show }: { h: Horizon; mark: string; tone: "long" | "mid" | "near"; show: "full" | "short" }) {
  const color = tone === "long" ? TONE_TEXT[longTone(h.verdict)] : "text-foreground";
  const lines = show === "full" ? h.lines : [h.summary ?? "", h.detail ?? ""].filter(Boolean);
  return (
    <div className="min-w-0 rounded-lg border border-border p-3">
      <div className="text-xs font-semibold text-muted-foreground">
        {mark} {h.title}
      </div>
      <div className={`mt-1 break-keep text-sm font-semibold ${color}`}>{h.verdict}</div>
      <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
        {lines.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      {h.levels.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {h.levels.map((lv) => (
            <span key={lv.label} title={lv.note ?? undefined} className="rounded-md border border-border px-1.5 py-0.5 text-[11px]">
              <span className="text-muted-foreground">{lv.label} </span>
              <span className="font-medium tabular-nums">{lv.value}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function ReportBody({ ticker, r }: { ticker: string; r: ReportTicker }) {
  const v = verdictOf(r.score);
  const tg = r.target;
  const f63 = tg?.reach?.["63"] ?? null;
  const H = r.horizons;
  return (
    <CardContent className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-lg font-bold">{ticker}</span>
        <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${v.cls}`}>{r.verdict}</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          가격 기준 {r.score}/4 · {r.as_of.slice(5).replace("-", "/")} 마감 {fmtPrice(r.close)} · {r.range_label ?? "-"}
        </span>
      </div>

      {H && (
        <div className="grid gap-2 lg:grid-cols-3">
          <HorizonBox h={H.long} mark="🔭" tone="long" show="short" />
          <HorizonBox h={H.mid} mark="📅" tone="mid" show="short" />
          <HorizonBox h={H.near} mark="⚡" tone="near" show="short" />
        </div>
      )}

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

      <details className="rounded-lg border border-border p-3 text-sm">
        <summary className="cursor-pointer font-medium">근거·상세 (저평가 4조건 · 지평별 전체 문장 · 시간축 신호 · 옵션 시계판)</summary>
        <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
          {r.checks.map((c) => (
            <li key={c.name} className={c.ok ? "" : "text-muted-foreground"}>
              <span className={c.ok ? "font-semibold text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}>{c.ok ? "✓" : "✗"}</span> {c.name}
              {c.ok && <span className="font-medium"> · {c.value}</span>}
            </li>
          ))}
        </ul>
        {H && (
          <div className="mt-3 grid gap-2 lg:grid-cols-3">
            <HorizonBox h={H.long} mark="🔭" tone="long" show="full" />
            <HorizonBox h={H.mid} mark="📅" tone="mid" show="full" />
            <HorizonBox h={H.near} mark="⚡" tone="near" show="full" />
          </div>
        )}
        <ul className="mt-3 list-disc space-y-1 pl-5 text-muted-foreground">
          {r.reasons.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">4개 시간축 신호: {r.signals_line || "-"}</p>
        <p className="mt-1 text-xs text-muted-foreground">옵션 시계판: {r.options_line || "-"}</p>
      </details>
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
