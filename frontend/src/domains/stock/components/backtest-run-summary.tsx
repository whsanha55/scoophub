"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  FAMILY_LABELS,
  fmtDate,
  fmtPct,
  fmtPctPlain,
  fmtSharpe,
  headline,
  PARAM_LABELS,
  paramText,
  unstableParams,
  verdicts,
  type BacktestRun,
  type BacktestStrategy,
  type Tone,
} from "../lib/backtest";

const TONE_CLASS: Record<Tone, string> = {
  good: "text-emerald-600 dark:text-emerald-400",
  warn: "text-amber-600 dark:text-amber-400",
  bad: "text-destructive",
  muted: "text-muted-foreground",
};
const TONE_MARK: Record<Tone, string> = { good: "✓", warn: "⚠", bad: "✕", muted: "·" };

// 선택한 실행 한 건 — 지표 카드 · 판정 · walk-forward 창 · 파라미터 안정성
export function BacktestRunSummary({
  run,
  strategy,
}: {
  run: BacktestRun;
  strategy?: BacktestStrategy;
}) {
  const { stats, benchmark, gap } = headline(run);
  const notes = verdicts(run);
  const windows = run.detail.windows ?? [];
  const picks = run.detail.pick_counts ?? {};
  const unstable = unstableParams(run);
  const scope = run.mode === "full" ? "전체 구간" : "검정(OOS)";

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
          <span className="font-mono">{run.strategy_id}</span>
          <Badge variant="outline">{FAMILY_LABELS[run.family] ?? run.family}</Badge>
          <Badge variant="secondary">{run.mode === "full" ? "전체 구간" : "walk-forward"}</Badge>
          <span className="text-sm font-normal text-muted-foreground">
            #{run.id} · {fmtDate(run.start_date)} ~ {fmtDate(run.end_date)} · {run.tickers}종 ·{" "}
            {(run.duration_ms / 1000).toFixed(1)}초
          </span>
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {strategy?.description ?? run.strategy_id}
          {Object.keys(run.params).length > 0 && <> — {paramText(run.params)}</>}
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {stats && benchmark ? (
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Metric label={`Sharpe (${scope})`} value={fmtSharpe(stats.sharpe)} sub={`보유 ${fmtSharpe(benchmark.sharpe)}`} />
            <Metric label="CAGR" value={fmtPct(stats.cagr)} sub={`보유 ${fmtPct(benchmark.cagr)}`} />
            <Metric label="최대 낙폭" value={fmtPct(stats.max_drawdown)} sub={`보유 ${fmtPct(benchmark.max_drawdown)}`} />
            <Metric label="평균 노출" value={fmtPctPlain(stats.exposure)} sub={`연매매 ${stats.trades_per_year.toFixed(1)}회`} />
            <Metric
              label="과적합 격차"
              value={gap != null ? fmtSharpe(gap) : "-"}
              sub={
                run.mode === "full"
                  ? "측정 안 함"
                  : `전체최적 ${fmtSharpe(run.metrics.full_sample?.sharpe)} − ${scope}`
              }
            />
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">지표가 없습니다 (유니버스가 비어 있던 실행).</p>
        )}

        {notes.length > 0 && (
          <ul className="space-y-1 text-sm" aria-label="판정">
            {notes.map((n) => (
              <li key={n.text} className={TONE_CLASS[n.tone]}>
                <span aria-hidden="true">{TONE_MARK[n.tone]}</span> {n.text}
              </li>
            ))}
          </ul>
        )}

        {windows.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">검정 창 (학습 3년 → 검정 1년)</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>검정 기간</TableHead>
                  <TableHead className="text-right">학습 Sharpe</TableHead>
                  <TableHead className="text-right">검정 Sharpe</TableHead>
                  <TableHead className="text-right">검정 CAGR</TableHead>
                  <TableHead className="text-right">검정 MDD</TableHead>
                  <TableHead>선택된 파라미터</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {windows.map((w) => (
                  <TableRow key={w.test}>
                    <TableCell className="whitespace-nowrap font-mono text-xs">{w.test.replace("~", " ~ ")}</TableCell>
                    <TableCell className="text-right text-muted-foreground">{fmtSharpe(w.train_sharpe)}</TableCell>
                    <TableCell className={`text-right font-medium ${w.test_sharpe < 0 ? "text-destructive" : ""}`}>
                      {fmtSharpe(w.test_sharpe)}
                    </TableCell>
                    <TableCell className="text-right">{fmtPct(w.test_cagr)}</TableCell>
                    <TableCell className="text-right">{fmtPct(w.test_max_drawdown)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{paramText(w.best)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {Object.keys(picks).length > 0 && (
          <div className="space-y-1 text-sm">
            <h3 className="font-semibold">파라미터 안정성 (창마다 고른 횟수)</h3>
            <ul className="space-y-0.5 text-muted-foreground">
              {Object.entries(picks).map(([k, counts]) => (
                <li key={k}>
                  <span className={unstable.includes(k) ? "text-amber-600 dark:text-amber-400" : ""}>
                    {unstable.includes(k) ? "⚠" : "✓"}
                  </span>{" "}
                  {PARAM_LABELS[k] ?? k} ({k}) : {Object.entries(counts).map(([v, c]) => `${v}×${c}`).join(", ")}
                </li>
              ))}
            </ul>
            <p className="text-xs">
              ✓ 값이 창마다 같으면 안정, ⚠ 바뀌면 그 파라미터는 우연(특히 공통 필터)일 가능성이 크다.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold">{value}</dd>
      <dd className="text-xs text-muted-foreground">{sub}</dd>
    </div>
  );
}
