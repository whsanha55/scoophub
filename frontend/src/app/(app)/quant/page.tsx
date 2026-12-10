"use client";

import { useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { useQuant } from "@/domains/quant/hooks/use-quant";
import { AllocCard, BreadthMeters, NowCard } from "@/domains/quant/components/quant-cards";
import { CellTable, EraTable, RecoverTable } from "@/domains/quant/components/quant-tables";
import { currentCell, fmtGenerated } from "@/domains/quant/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

// 나스닥100 · 주요 ETF 확률 대시보드 — 호스트 분석 파이프라인의 결과(dashboard.json)를 읽기 전용으로 보여준다.
// 값은 매일 09:20 자동 갱신. 조건부 확률은 기술이지 매매 규칙이 아니다(분석 전용).
export default function QuantPage() {
  const { data, loading, error, refetch } = useQuant();
  const [ticker, setTicker] = useState("QQQ");

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const nowRow = data?.now.find((n) => n.ticker === ticker) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Activity className="h-6 w-6" /> 퀀트 확률
          </h1>
          {data && (
            <p className="mt-1 text-sm text-muted-foreground">
              나스닥100 {data.universe.ndx}종 · 주요 ETF {data.universe.etf}종 · 일봉 기준일 {data.as_of} · 생성 {fmtGenerated(data.generated_at)} · 매일 09:20 자동 갱신
            </p>
          )}
        </div>
        <Button variant="outline" onClick={() => void refetch()} disabled={loading} aria-label="새로고침" className="w-fit cursor-pointer">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> 새로고침
        </Button>
      </div>

      {error && (
        <Card>
          <CardContent>
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">분석 결과는 호스트의 매일 09:20 작업이 만듭니다. 잠시 뒤 다시 시도해 주세요.</p>
          </CardContent>
        </Card>
      )}

      {loading && !data && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-72 rounded-xl" />
          ))}
        </div>
      )}

      {data && (
        <>
          <section aria-label="지금 상태" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {data.now.map((row) => (
              <NowCard key={row.ticker} row={row} data={data} />
            ))}
          </section>

          <BreadthMeters sma50={data.breadth.sma50} sma200={data.breadth.sma200} />

          <Tabs value={ticker} onValueChange={setTicker}>
            <TabsList aria-label="종목 선택">
              {data.now.map((n) => (
                <TabsTrigger key={n.ticker} value={n.ticker}>
                  {n.ticker}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">{ticker} — 낙폭 구간별 전고점 회복 확률</CardTitle>
                <p className="text-sm text-muted-foreground">그 시점의 1년 최고가를 N개월 안에 다시 닿을 확률. “반등”과 “본전 회복”은 다르다.</p>
              </CardHeader>
              <CardContent>
                <RecoverTable rows={data.recover[ticker]} current={nowRow?.bucket ?? null} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">{ticker} — 상태별 3개월 뒤 분포</CardTitle>
                <p className="text-sm text-muted-foreground">200일선 위/아래 × 변동성 국면(지난 3년 내 순위). P(+) = 상승 확률, 중앙값·p10·p90은 수익률.</p>
              </CardHeader>
              <CardContent>
                <CellTable cells={data.cells[ticker]} current={nowRow ? currentCell(nowRow, data.cells[ticker]) : null} />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">시대별 안정성 — 200일선 위/아래에서 3개월 뒤 P(+)</CardTitle>
              <p className="text-sm text-muted-foreground">같은 상태라도 시대(닷컴·금융위기·2010년대·2020~22)마다 확률이 크게 다르다.</p>
            </CardHeader>
            <CardContent className="grid gap-6 md:grid-cols-3">
              {(["QQQ", "SOXX", "SMH"] as const).map((t) => (
                <div key={t}>
                  <h3 className="mb-2 font-semibold">{t}</h3>
                  <EraTable rows={data.eras[t]} />
                </div>
              ))}
            </CardContent>
          </Card>

          <AllocCard alloc={data.alloc} />

          <details className="rounded-lg border border-border p-3 text-sm">
            <summary className="cursor-pointer font-medium">읽을 때 주의</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
              {data.caveats.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </details>
        </>
      )}
    </div>
  );
}
