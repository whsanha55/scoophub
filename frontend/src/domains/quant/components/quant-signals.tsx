"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { SignalsTf } from "../types";
import { TONE_TEXT, eventTone, fmtPct, fmtProb } from "../lib/format";

const TFS = [
  { key: "1h", label: "1시간봉" },
  { key: "4h", label: "4시간봉" },
  { key: "1d", label: "일봉" },
  { key: "1w", label: "주봉" },
] as const;

/** 시간축별 이벤트 백테스트 — MACD·RSI·볼린저·이평 크로스 → N 뒤 상승 확률. QQQ·SOXX */
export function SignalsSection({ sig, ticker }: { sig: SignalsTf; ticker: string }) {
  const [tf, setTf] = useState<string>("1d");
  const block = sig.tickers[ticker]?.tf?.[tf];
  if (!block) return null;
  const state = tf === "1w" ? block.state_now ?? block.state : block.state;
  const horizons = Object.keys(block.events[0]?.h ?? {});
  return (
    <Card className="min-w-0" data-testid={`signals-${ticker}`}>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">{ticker} — 시간축별 이벤트 백테스트: 신호 → N 뒤 상승 확률</CardTitle>
        <p className="text-sm text-muted-foreground">
          크로스한 봉의 종가에 샀을 때 N뒤 종가. 칸: P(+) (평소) · 중앙값 · n(유효 표본). 평소와 유의하게 다른 칸(|z| ≥ 2)만 색을 칠한다 — 초록은 평소보다 높음, 빨강은 낮음.
          {tf === "1h" || tf === "4h" ? " 1시간·4시간봉은 최근 2년만 있어 표본이 작다." : ""}
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <Tabs value={tf} onValueChange={setTf}>
          <TabsList aria-label="시간축">
            {TFS.filter((x) => sig.tickers[ticker]?.tf?.[x.key]).map((x) => (
              <TabsTrigger key={x.key} value={x.key}>
                {x.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {state && (
          <p className="text-sm" data-testid="signal-state">
            지금({block.label} · {block.bars.toLocaleString()}봉 · {block.range}): RSI14 <span className="font-medium tabular-nums">{state.rsi14.toFixed(0)}</span> · 20기간선{" "}
            {state.above_sma20 ? "위" : "아래"} · MACD <span className="font-medium">{state.last_event}</span> 상태({state.last_event_at ?? "-"}, {state.last_event_bars_ago ?? "-"}봉 전) · 0선{" "}
            {state.macd_above_zero ? "위" : "아래"}
          </p>
        )}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>신호</TableHead>
                {horizons.map((h) => (
                  <TableHead key={h} className="text-right">
                    {h} 뒤
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {block.events.map((e) => {
                const isNow = state != null && e.name === `MACD ${state.last_event}`;
                return (
                  <TableRow key={e.name} className={isNow ? "bg-primary/10" : undefined} aria-current={isNow ? "true" : undefined}>
                    <TableCell className="whitespace-nowrap font-medium">
                      {e.name}
                      {isNow && (
                        <Badge className="ml-2" variant="secondary">
                          지금
                        </Badge>
                      )}
                    </TableCell>
                    {horizons.map((h) => {
                      const s = e.h[h];
                      if (!s) return <TableCell key={h} className="text-right text-muted-foreground">-</TableCell>;
                      return (
                        <TableCell key={h} className="text-right align-top">
                          <div className={`font-medium tabular-nums ${TONE_TEXT[eventTone(s)]}`}>
                            {fmtProb(s.pup)} <span className="text-xs font-normal text-muted-foreground">(평소 {fmtProb(s.base_pup)})</span>
                          </div>
                          <div className="text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
                            중앙값 {fmtPct(s.median)} · n={s.n.toLocaleString()}({s.neff.toLocaleString()})
                          </div>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
