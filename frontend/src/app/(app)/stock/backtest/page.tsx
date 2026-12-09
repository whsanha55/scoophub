"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useBacktestRuns, useBacktestStrategies } from "@/domains/stock/hooks/use-backtest";
import { BacktestEquityChart } from "@/domains/stock/components/backtest-equity-chart";
import { BacktestRunForm } from "@/domains/stock/components/backtest-run-form";
import { BacktestRunSummary } from "@/domains/stock/components/backtest-run-summary";
import { BacktestRunTable } from "@/domains/stock/components/backtest-run-table";
import type { BacktestRun, RunRequest } from "@/domains/stock/lib/backtest";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

// 주식 백테스트 — 전략 7종을 walk-forward 로 검증하고 실행 기록을 비교한다(분석 전용, 자동 매매 없음).
export default function StockBacktestPage() {
  const { strategies, error: strategiesError, fetchStrategies } = useBacktestStrategies();
  const { runs, loading: runsLoading, error: runsError, fetchRuns, run, fetchRun } = useBacktestRuns();
  const [selected, setSelected] = useState<BacktestRun | null>(null);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  const select = async (id: number) => {
    const detail = await fetchRun(id);
    if (detail) setSelected(detail);
  };

  useEffect(() => {
    // 목록은 equity 가 비어 있어 첫 건은 상세로 받는다 (아래 콜백은 모두 useCallback([]) 로 고정)
    void (async () => {
      await fetchStrategies();
      const list = await fetchRuns();
      if (list[0]) setSelected(await fetchRun(list[0].id));
    })();
  }, [fetchStrategies, fetchRuns, fetchRun]);

  const handleRun = async (req: RunRequest) => {
    setRunning(true);
    setRunError(null);
    try {
      setSelected(await run(req));
    } catch (err) {
      setRunError(err instanceof Error ? err.message : "실행에 실패했습니다");
    } finally {
      setRunning(false);
    }
  };

  const selectedStrategy = strategies.find((s) => s.id === selected?.strategy_id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <Link
          href="/stock"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> 주식
        </Link>
        <h1 className="text-2xl font-bold">백테스트</h1>
        <p className="text-sm text-muted-foreground">
          관심종목 전체({selected?.tickers ?? "-"}종) 일봉으로 전략을 검증한다. t 종가 신호 → 다음 날 시가 체결, 왕복 비용
          0.1%. 벤치마크는 1/N 단순 보유. 분석 전용 — 자동 매매는 하지 않는다.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">실행</CardTitle>
        </CardHeader>
        <CardContent>
          {strategiesError ? (
            <p className="text-sm text-destructive">{strategiesError}</p>
          ) : (
            <BacktestRunForm strategies={strategies} running={running} error={runError} onRun={handleRun} />
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,500px)]">
        <div className="space-y-6">
          {selected ? (
            <>
              <BacktestRunSummary run={selected} strategy={selectedStrategy} />
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">에쿼티 곡선</CardTitle>
                </CardHeader>
                <CardContent>
                  <BacktestEquityChart run={selected} />
                </CardContent>
              </Card>
            </>
          ) : (
            <>
              {runsLoading && <Skeleton className="h-64 rounded-xl" />}
              {!runsLoading && runs.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  아직 실행 기록이 없습니다. 관리자가 먼저 실행하면 결과가 여기에 나타납니다.
                </p>
              )}
            </>
          )}
        </div>
        <BacktestRunTable runs={runs} selectedId={selected?.id ?? null} onSelect={(id) => void select(id)} />
      </div>
      {runsError && <p className="text-sm text-destructive">{runsError}</p>}
    </div>
  );
}
