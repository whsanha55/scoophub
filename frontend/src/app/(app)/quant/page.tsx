"use client";

import { useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { useQuant } from "@/domains/quant/hooks/use-quant";
import type { ShortBucketRow } from "@/domains/quant/types";
import { AllocCard, BreadthMeters, NowCard } from "@/domains/quant/components/quant-cards";
import { ShortBaseTable, ShortGrid, ShortTable, XsecTable } from "@/domains/quant/components/quant-short";
import { CellTable, EraTable, RecoverTable } from "@/domains/quant/components/quant-tables";
import { ForecastSection } from "@/domains/quant/components/quant-forecast";
import { ReportCards } from "@/domains/quant/components/quant-report";
import { SignalsSection } from "@/domains/quant/components/quant-signals";
import { OptionsSection, SizingSection } from "@/domains/quant/components/quant-risk";
import { CommunitySection } from "@/domains/quant/components/quant-community";
import { ComboSection } from "@/domains/quant/components/quant-combo";
import { SigmaSection } from "@/domains/quant/components/quant-sigma";
import {
  currentCell,
  dowLabel,
  fmtGenerated,
  rsi14Bucket,
  rsi2Bucket,
  streakBucket,
  vixBucket,
  vixChgBucket,
  prevBucket,
  weekBucket,
} from "@/domains/quant/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const D1D5 = [
  { key: "d1", label: "1일" },
  { key: "d5", label: "5일(1주)" },
] as const;
const D5D21 = [
  { key: "d5", label: "5일(1주)" },
  { key: "d21", label: "21일(1개월)" },
] as const;

// 나스닥100 · 주요 ETF 확률 대시보드 — 호스트 분석 파이프라인의 결과(dashboard.json)를 읽기 전용으로 보여준다.
// 단기(일·주 단위)를 앞에, 중장기(200일선·개월 단위)는 접어서 아래에 둔다.
// 값은 매일 09:20 자동 갱신. 조건부 확률은 기술이지 매매 규칙이 아니다(분석 전용).
export default function QuantPage() {
  const { data, loading, error, refetch } = useQuant();
  const [ticker, setTicker] = useState("QQQ");

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const nowRow = data?.now.find((n) => n.ticker === ticker) ?? null;
  const tickers = data?.now.map((n) => n.ticker) ?? [];
  const short = data?.short;
  const sn = short?.now?.[ticker];
  // 요일 표는 bucket 열 이름이 "월"~"금" — 같은 표 컴포넌트를 쓰기 위해 이름만 바꾼다
  const dowRows: ShortBucketRow[] | undefined = short?.dow?.[ticker]?.map((r) => ({ bucket: r.dow, d1: r.d1, d5: r.d5 }));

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
          <h2 className="text-lg font-semibold">오늘 리포트 — 저평가인지 · 목표가 · 손절가 · 기대 시점</h2>
          <p className="-mt-4 text-sm text-muted-foreground">
            저평가 판정은 가격 기준 4조건(1년 고가 대비 낙폭 · 200일선 · RSI · 나스닥100 브레드스). 목표가는 &quot;지금과 같은 상태였던 날들의 3개월 뒤 수익률 중앙값&quot;, 손절가는 &quot;그 상태의 한 달
            경로 최저점 중 하위 10% 지점&quot; — 손으로 넣은 숫자가 아니다. 분석 전용.
          </p>
          {data.report ? (
            <ReportCards report={data.report} />
          ) : (
            <p className="text-sm text-muted-foreground">일일 리포트가 아직 없습니다 — 다음 날 09:20 갱신 뒤 보입니다.</p>
          )}

          <h2 className="text-lg font-semibold">지금 상태</h2>
          <section aria-label="지금 상태" className="-mt-2 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {data.now.map((row) => (
              <NowCard key={row.ticker} row={row} data={data} />
            ))}
          </section>

          <h2 className="text-lg font-semibold">단기·중기 — 일·주 단위 조건부</h2>
          <p className="-mt-4 text-sm text-muted-foreground">
            &quot;그날 마감에 샀을 때&quot; 기준. 1일 뒤 P(+) 는 조건과 거의 무관하게 50~57% — 방향 정보가 사실상 없다. 5일·21일은 조건에 따라 벌어지므로 n 과 기본 확률과의 차이를 함께 본다.
          </p>

          <Tabs value={ticker} onValueChange={setTicker}>
            <TabsList aria-label="종목 선택">
              {tickers.map((t) => (
                <TabsTrigger key={t} value={t}>
                  {t}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <ShortBaseTable base={short?.base} tickers={tickers} />

          {short && (
            <>
              <ShortGrid cells={short.cells?.[ticker]} now={sn} />

              <div className="grid gap-4 xl:grid-cols-2">
                <ShortTable
                  title="전일 수익률 → 다음 1일·5일"
                  note="전일 급락·급등 뒤의 단기 반전/모멘텀."
                  rows={short.prev?.[ticker]}
                  cols={[...D1D5]}
                  current={prevBucket(sn?.r1)}
                />
                <ShortTable
                  title="지난 1주(5일) 수익률 → 다음 5일·21일"
                  note="주 단위 모멘텀이 이어지는지, 되돌리는지."
                  rows={short.week?.[ticker]}
                  cols={[...D5D21]}
                  current={weekBucket(sn?.mom5)}
                />
                <ShortTable
                  title="연속 하락 일수 → 다음 1일·5일"
                  note="오늘 포함 연속 하락일. 5일 이상은 표본이 수십~수백일로 작다."
                  rows={short.streak?.[ticker]}
                  cols={[...D1D5]}
                  current={streakBucket(sn?.down_streak)}
                />
                <ShortTable
                  title="RSI(14) 구간 → 다음 5일·21일"
                  note="30 미만·70 초과 구간은 표본이 작다(n 확인)."
                  rows={short.rsi14?.[ticker]}
                  cols={[...D5D21]}
                  current={rsi14Bucket(sn?.rsi14)}
                />
                <ShortTable
                  title="RSI(2) 구간 → 다음 1일·5일"
                  note="초단기 과매수·과매도."
                  rows={short.rsi2?.[ticker]}
                  cols={[...D1D5]}
                  current={rsi2Bucket(sn?.rsi2)}
                />
                <ShortTable title="요일(마감 기준) → 다음 1일·다음 주" note="달력 효과 — 차이가 나도 크기는 1~3%p." rows={dowRows} cols={[...D1D5]} current={dowLabel(data.as_of)} />
                {ticker === "QQQ" && (
                  <>
                    <ShortTable title="VIX 수준 → 다음 1일·5일" note="변동성 수준 자체보다는 급등·급락이 정보다." rows={short.vix?.QQQ} cols={[...D1D5]} current={vixBucket(sn?.vix)} />
                    <ShortTable
                      title="VIX 전일 변화 → 다음 1일·5일"
                      note="VIX 가 하루에 10% 이상 움직인 날."
                      rows={short.vixchg?.QQQ}
                      cols={[...D1D5]}
                      current={vixChgBucket(sn?.vix_chg)}
                    />
                  </>
                )}
              </div>

              <XsecTable rows={short.xsec_prev} />
            </>
          )}

          {data.signals ? (
            <SignalsSection sig={data.signals} ticker={ticker} />
          ) : (
            <p className="text-sm text-muted-foreground">시간축별 이벤트 백테스트 결과가 아직 없습니다.</p>
          )}

          {data.options ? (
            <OptionsSection opt={data.options} />
          ) : (
            <p className="text-sm text-muted-foreground">옵션 시계판이 아직 없습니다.</p>
          )}

          {data.community ? (
            <CommunitySection cm={data.community} />
          ) : (
            <p className="text-sm text-muted-foreground">커뮤니티 전략 검증 결과가 아직 없습니다.</p>
          )}

          {data.combo4h ? (
            <ComboSection cm={data.combo4h} />
          ) : (
            <p className="text-sm text-muted-foreground">4시간 콤보 결과가 아직 없습니다.</p>
          )}

          {data.sigrange ? (
            <SigmaSection sr={data.sigrange} />
          ) : (
            <p className="text-sm text-muted-foreground">시그마 레인지 결과가 아직 없습니다.</p>
          )}

          <details className="rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-medium">리스크 관리 백테스트 — 변동성 조절 보유·200일선 필터·분할 매수 (펼치기)</summary>
            <div className="mt-4">{data.sizing ? <SizingSection sizing={data.sizing} /> : <p className="text-sm text-muted-foreground">결과가 아직 없습니다.</p>}</div>
          </details>

          {data.forecast ? (
            <ForecastSection fc={data.forecast} ticker={ticker} />
          ) : (
            <p className="text-sm text-muted-foreground">적중 검증(예측 기록) 결과가 아직 없습니다 — 다음 날 09:20 갱신 뒤 보입니다.</p>
          )}
          {data.forecast && !data.forecast.tickers[ticker] && (
            <p className="-mt-4 text-xs text-muted-foreground">적중 검증은 QQQ·SOXX 두 종목만 합니다(집중 분석 대상).</p>
          )}

          <details className="rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-medium">중장기 참고 — 200일선·개월 단위 (펼치기)</summary>
            <div className="mt-4 space-y-4">
              <BreadthMeters sma50={data.breadth.sma50} sma200={data.breadth.sma200} />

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
            </div>
          </details>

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
