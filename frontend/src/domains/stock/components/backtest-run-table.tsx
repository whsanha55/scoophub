"use client";

import { useState } from "react";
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
  fmtSharpe,
  headline,
  rankRuns,
  type BacktestRun,
} from "../lib/backtest";

// 저장된 실행 목록 — 내세우는 Sharpe 내림차순(walk-forward 는 OOS). 행을 눌러 선택.
export function BacktestRunTable({
  runs,
  selectedId,
  onSelect,
}: {
  runs: BacktestRun[];
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  const families = ["all", ...new Set(runs.map((r) => r.family))];
  const [family, setFamily] = useState("all");

  const ranked = rankRuns(runs, family);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-lg">
          <span>실행 기록 {runs.length}건</span>
          <select
            aria-label="가족 필터"
            className="h-7 rounded-lg border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            value={family}
            onChange={(e) => setFamily(e.target.value)}
          >
            {families.map((f) => (
              <option key={f} value={f}>
                {f === "all" ? "전체 가족" : (FAMILY_LABELS[f] ?? f)}
              </option>
            ))}
          </select>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {runs.length === 0 ? (
          <p className="text-sm text-muted-foreground">아직 실행 기록이 없습니다.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>전략</TableHead>
                <TableHead className="text-right whitespace-nowrap">Sharpe / 보유</TableHead>
                <TableHead className="text-right">CAGR</TableHead>
                <TableHead className="text-right">MDD</TableHead>
                <TableHead className="text-right whitespace-nowrap">격차</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ranked.map((r, i) => {
                const { stats, benchmark, gap } = headline(r);
                const beats = stats && benchmark && stats.sharpe > benchmark.sharpe;
                return (
                  <TableRow
                    key={r.id}
                    data-state={r.id === selectedId ? "selected" : undefined}
                    className="cursor-pointer"
                    onClick={() => onSelect(r.id)}
                  >
                    <TableCell className="text-xs text-muted-foreground">{i + 1}</TableCell>
                    <TableCell>
                      <button
                        type="button"
                        className="text-left font-mono text-xs font-medium underline-offset-2 hover:underline"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(r.id);
                        }}
                        aria-pressed={r.id === selectedId}
                      >
                        {r.strategy_id}
                      </button>
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        <Badge variant="outline" className="text-[10px]">
                          {FAMILY_LABELS[r.family] ?? r.family}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground">
                          {r.mode === "full" ? "전체" : "WF"} · {fmtDate(r.end_date)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right">
                      <span className={`font-medium ${beats ? "text-emerald-600 dark:text-emerald-400" : ""}`}>
                        {fmtSharpe(stats?.sharpe)}
                      </span>{" "}
                      <span className="text-muted-foreground">/ {fmtSharpe(benchmark?.sharpe)}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right">{fmtPct(stats?.cagr)}</TableCell>
                    <TableCell className="whitespace-nowrap text-right">{fmtPct(stats?.max_drawdown)}</TableCell>
                    <TableCell className={`whitespace-nowrap text-right ${gap != null && gap > 0.2 ? "text-destructive" : ""}`}>
                      {fmtSharpe(gap)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          Sharpe 는 walk-forward 는 검정(OOS), 전체 구간 실행은 전체. 격차 = 전체 구간 최적 − OOS (양수면 과적합 경고).
        </p>
      </CardContent>
    </Card>
  );
}
